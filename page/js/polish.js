// Polish with Claude: hands the comment being written to Claude Code, which rewrites it and posts it once the person agrees.
import { $, plainText, store } from "./util.js";
import { currentDetail, draftKey, st } from "./state.js";
import { rangeText, threadRangeText } from "./patch.js";
import { askClaudeToPolish, refreshPull } from "./actions.js";
import { codeContext } from "./line-selection.js";
import { editDraftKey } from "./views/comment-body.js";
import { COMPOSER_DRAFT } from "./views/comment-box.js";
import { findSubject } from "./views/reactions.js";
import { toast } from "./views/toast.js";

const PASTE_BACK =
  "Don't post it: give me the final text in a code block, so that I can paste it back.";

// For each place a comment is written in: what Claude is told, and how to know that it was posted.
const PLACE2DRAFT = {
  reply: replyDraft,
  composer: composerDraft,
  edit: editDraft,
  review: reviewDraft,
};

export async function polishDraft(button) {
  const d = currentDetail();
  const draft = PLACE2DRAFT[button.dataset.place](d, button);
  const text = draft.read()?.trim();
  if (!text) {
    toast("Write a comment first.");
    return;
  }
  const opened = await askClaudeToPolish(d, {
    context: draft.context,
    draft: text,
    whenReady: draft.whenReady,
  });
  if (opened) st.polishing.push({ ...draft, pull: pullId(d), text });
}

// Back from Claude Code: the comment may have been posted there.
export function refreshPolished() {
  const d = st.view && currentDetail();
  if (d && st.polishing.some(({ pull }) => pull === pullId(d)))
    refreshPull(d.repo, d.number);
}

// A draft Claude posted leaves its box, so it isn't sent twice; one changed since stays.
export function dropPostedDrafts(d) {
  st.polishing = st.polishing.filter((draft) => {
    if (draft.pull !== pullId(d) || !draft.isPosted(d)) return true;
    if (draft.read()?.trim() === draft.text) draft.clear();
    return false;
  });
}

const pullId = (d) => `${d.repo}#${d.number}`;

function replyDraft(d, button) {
  const id = button.closest("[data-thread]").dataset.thread;
  const thread = d.threads.find((t) => t.id === id);
  const key = button.closest(".thread").querySelector(".reply").dataset.draft;
  const known = idsOf(thread.comments);
  return {
    ...typedDraft(key),
    context: [
      `My draft is a reply in the thread on ${thread.path}${
        thread.on_file ? "" : `, ${threadRangeText(thread)}`
      }.`,
      { code: thread.on_file ? "" : thread.diff_hunk },
      {
        quote: thread.comments
          .map((c) => `${c.author}: ${c.body ?? plainText(c.body_html)}`)
          .join("\n\n"),
      },
    ],
    whenReady: postWith("reply_to_thread", { thread_id: id }),
    isPosted: (now) =>
      hasNewOwn(now, now.threads.find((t) => t.id === id)?.comments, known),
  };
}

function composerDraft(d) {
  const target = st.composer;
  const { snippet } = codeContext(target, "");
  const known = idsOf(d.threads);
  return {
    ...typedDraft(COMPOSER_DRAFT),
    context: [
      `My draft is a new comment on ${target.path}${
        target.line ? `, ${rangeText(target)}` : " (the whole file)"
      }.`,
      { code: snippet },
    ],
    whenReady: postWith("add_review_comment", {
      repo: d.repo,
      number: d.number,
      head_sha: d.head_sha,
      ...target,
    }),
    isPosted: (now) =>
      now.threads.some(
        (t) =>
          t.path === target.path &&
          !known.has(t.id) &&
          t.comments[0]?.author === now.viewer
      ),
    clear: () => {
      delete st.texts[COMPOSER_DRAFT];
      if (st.composer === target) st.composer = null;
    },
  };
}

function editDraft(d) {
  const { id, place } = st.editing;
  const subject = findSubject(d, id);
  const isPending = place === "pending";
  const pending = isPending && st.pending.find((p) => p.id === id);
  const before = subject?.body;
  return {
    ...typedDraft(editDraftKey(id)),
    context: [
      isPending
        ? `My draft is a comment on ${pending.path}, ${
            rangeText(pending) || "the whole file"
          }, that I haven't sent yet.`
        : `My draft is a new version of ${
            subject === d ? "the pull request's description" : "my own comment"
          }.`,
    ],
    whenReady: isPending
      ? PASTE_BACK
      : `${postWith("update_comment", {
          comment_id: id,
        })} Its previous_body is the text now on GitHub: read it first, unchanged.`,
    isPosted: (now) => !isPending && findSubject(now, id)?.body !== before,
    clear: () => {
      delete st.texts[editDraftKey(id)];
      if (st.editing?.id === id) st.editing = null;
    },
  };
}

function reviewDraft(d) {
  const known = idsOf(d.timeline);
  const key = draftKey("review");
  return {
    context: ["My draft is the main comment of my review."],
    // The comments kept for the review are only in the page, so the review has to be sent from there.
    whenReady: st.pending.length
      ? PASTE_BACK
      : `${postWith("submit_review", {
          repo: d.repo,
          number: d.number,
          event: "COMMENT",
        })} Ask me first if it should approve or request changes instead.`,
    read: () => $("review-text")?.value ?? store.get(key, ""),
    clear: () => {
      store.del(key);
      if ($("review-text")) $("review-text").value = "";
    },
    isPosted: (now) => hasNewOwn(now, now.timeline, known),
  };
}

const typedDraft = (key) => ({
  read: () => st.texts[key],
  clear: () => delete st.texts[key],
});
const idsOf = (items) => new Set(items.map((item) => item.id));
const hasNewOwn = (d, items = [], known) =>
  items.some(
    (item) => item.author === d.viewer && item.body_html && !known.has(item.id)
  );
const postWith = (tool, args) =>
  `Once I say it's good, post it with the github-prs tool ${tool}, with these arguments and the final text as body: ${JSON.stringify(
    args
  )}.`;
