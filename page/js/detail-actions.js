import { $, store } from "./util.js";
import { currentDetail, draftKey, isViewed, st } from "./state.js";
import {
  askClaude,
  askClaudeAboutCode,
  errorText,
  sendComment,
  setFileViewed,
  setReaction,
  setThreadResolved,
  mergePull,
  viewInClaude,
} from "./actions.js";
import {
  closeComposer,
  codeContext,
  openComposer,
  takeHighlight,
} from "./line-selection.js";
import { revealLines } from "./expansion.js";
import { pickImages } from "./image-upload.js";
import { polishDraft } from "./polish.js";
import { dismissClipboard } from "./views/clipboard.js";
import {
  goToThread,
  setCommentsFilter,
  toggleCommentsPanel,
} from "./views/comments-panel.js";
import {
  COMPOSER_DRAFT,
  formatSelection,
  showPreview,
  showWriting,
} from "./views/comment-box.js";
import { focusComposer } from "./views/composer.js";
import {
  goToFile,
  renderViewed,
  rerenderPath,
  setFileOpen,
  keepingPlace,
  setDiffView,
  toggleKind,
} from "./views/diff.js";
import { toggleFullReview } from "./views/full-review.js";
import { toggleFolder } from "./views/file-tree.js";
import { renderDetail, renderReviewBar } from "./views/pull-detail.js";
import { findSubject, renderReactions } from "./views/reactions.js";
import {
  mergeMethodOf,
  renderMergeActions,
  saveMergeMethod,
} from "./views/merge-box.js";
import { toggleReviewBox } from "./views/review-box.js";
import { toast } from "./views/toast.js";

// What each button with a data-act does, given the button.
export const DETAIL_ACTIONS = {
  "dismiss-clipboard": dismissClipboard,
  "ask-about-clipboard": () => askClaude(st.clipboard),
  "toggle-tree": toggleTree,
  "toggle-full-review": toggleFullReview,
  "toggle-kind": (el) => toggleKind(el.dataset.name),
  "toggle-folder": (el) => toggleFolder(el.dataset.path),
  "toggle-comments": toggleCommentsPanel,
  "toggle-review": () => toggleReviewBox(renderReviewBar),
  "comments-filter": (el) => setCommentsFilter(el.dataset.filter),
  "go-to-thread": (el) => goToThread(el.dataset.id),
  "go-to-file": (el) => goToFile(+el.dataset.index),
  "jump-to-files": () => $("files-head").scrollIntoView(),
  "diff-view": (el) => setDiffView(el.dataset.view),
  "toggle-viewed": toggleViewed,
  "comment-file": commentOnFile,
  "expand-lines": expandLines,
  "view-in-claude": (el) => viewInClaude(currentDetail(), fileOf(el).path),
  "merge-menu": toggleMergeMenu,
  "merge-method": pickMergeMethod,
  "merge-ask": (el) => setMergeStep({ place: placeOf(el), name: "confirm" }),
  "merge-cancel": () => setMergeStep(null),
  "merge-now": () => {
    const d = currentDetail();
    mergePull(d, mergeMethodOf(d));
  },
  "pick-reaction": pickReaction,
  react: react,
  "show-resolved": showResolved,
  "resolve-thread": (el) => {
    const thread = threadOf(el);
    setThreadResolved(thread, !thread.resolved);
  },
  reply: reply,
  polish: polishDraft,
  format: formatSelection,
  "box-write": showWriting,
  "box-preview": showPreview,
  "pick-image": pickImages,
  "composer-cancel": cancelComposer,
  "comment-now": commentNow,
  "comment-later": commentLater,
  "ask-about-lines": askAboutLines,
  "ask-about-highlight": () => {
    const { target, text } = takeHighlight();
    askClaudeAboutCode(currentDetail(), codeContext(target, "", text));
  },
  "comment-highlight": () => openComposer(takeHighlight().target),
};

export function closeReactionPicker() {
  const subject = findSubject(currentDetail(), st.reactionPicker);
  st.reactionPicker = null;
  if (subject) renderReactions(subject);
}

const MERGE_STEP2FOCUS = {
  menu: ".mmenu [aria-pressed=true]",
  confirm: ".mconfirm [data-act=merge-cancel]",
};
// Redrawing the box loses the focus: it goes to the new step, or back to the button.
export function setMergeStep(step) {
  const { place } = step ?? st.mergeStep;
  st.mergeStep = step;
  renderMergeActions(currentDetail());
  document
    .querySelector(
      `[data-merge-place="${place}"] ${
        MERGE_STEP2FOCUS[step?.name] ?? ".split-main"
      }`
    )
    ?.focus({ preventScroll: true });
}

const placeOf = (el) => el.closest("[data-merge-place]").dataset.mergePlace;

function toggleMergeMenu(el) {
  const isOpen = el.getAttribute("aria-expanded") === "true";
  setMergeStep(isOpen ? null : { place: placeOf(el), name: "menu" });
}

function pickMergeMethod(el) {
  saveMergeMethod(currentDetail(), el.dataset.method);
  setMergeStep(null);
}

function toggleTree() {
  st.treeOpen = !st.treeOpen;
  store.set("tree-open", st.treeOpen);
  keepingPlace(renderDetail);
}

const fileIndexOf = (el) => +el.closest(".file").id.slice(5);
async function toggleViewed(el) {
  const d = currentDetail();
  const index = fileIndexOf(el);
  const { path } = d.files[index];
  const viewed = !isViewed(d, d.files[index]);
  const saving = setFileViewed(d, path, viewed);
  showViewed(index, viewed);
  if (!(await saving) && currentDetail() === d) showViewed(index, !viewed);
}
function showViewed(index, viewed) {
  setFileOpen(index, !viewed);
  renderViewed(index);
}
function commentOnFile(el) {
  const index = fileIndexOf(el);
  setFileOpen(index, true);
  openComposer({ path: currentDetail().files[index].path });
}

const fileOf = (el) => currentDetail().files[fileIndexOf(el)];
async function expandLines(el) {
  const f = fileOf(el);
  el.disabled = true;
  try {
    await revealLines(f, +el.dataset.gap, el.dataset.direction);
    if (st.view && currentDetail()?.files.some(({ path }) => path === f.path))
      rerenderPath(f.path);
  } catch (e) {
    el.disabled = false;
    toast(errorText(e, "load the file"));
  }
}

const subjectOf = (el) =>
  findSubject(currentDetail(), el.closest("[data-reacts]").dataset.reacts);
function pickReaction(el) {
  const subject = subjectOf(el);
  const wasOpen = st.reactionPicker === subject.id;
  if (st.reactionPicker) closeReactionPicker();
  st.reactionPicker = wasOpen ? null : subject.id;
  renderReactions(subject);
}
function react(el) {
  const subject = subjectOf(el);
  const { content } = el.dataset;
  const mine = subject.reactions.some((r) => r.content === content && r.mine);
  st.reactionPicker = null;
  setReaction(subject, content, !mine);
}

const threadOf = (el) =>
  currentDetail().threads.find(
    (t) => t.id === el.closest("[data-thread]").dataset.thread
  );
function showResolved(el) {
  const { id } = threadOf(el);
  if (!st.openThreads.delete(id)) st.openThreads.add(id);
  renderDetail();
}
async function reply(el) {
  const thread = threadOf(el);
  const box = el.closest(".thread").querySelector(".reply");
  const key = box.dataset.draft;
  const body = box.value.trim();
  if (!body) return box.focus();
  const sent = await sendComment(
    "reply_to_thread",
    { thread_id: thread.id, body },
    key
  );
  if (!sent) return;
  delete st.texts[key];
  if (st.view) renderDetail();
}

function cancelComposer() {
  delete st.texts[COMPOSER_DRAFT];
  closeComposer();
}
function composedComment() {
  const body = st.texts[COMPOSER_DRAFT]?.trim();
  if (!body) {
    toast("Write a comment first.");
    focusComposer();
    return null;
  }
  const { path, line, side, start_line, start_side } = st.composer;
  return { path, line, side, start_line, start_side, body };
}
async function commentNow() {
  const comment = composedComment();
  if (!comment) return;
  const d = currentDetail();
  const { composer } = st;
  const sent = await sendComment(
    "add_review_comment",
    { repo: d.repo, number: d.number, head_sha: d.head_sha, ...comment },
    COMPOSER_DRAFT
  );
  if (sent && st.composer === composer) cancelComposer();
}
function commentLater() {
  const comment = composedComment();
  if (!comment) return;
  st.pending.push({ id: Math.random().toString(36).slice(2), ...comment });
  store.set(draftKey("inline"), st.pending);
  cancelComposer();
  renderReviewBar(currentDetail());
}
function askAboutLines() {
  const question = st.texts[COMPOSER_DRAFT]?.trim() ?? "";
  askClaudeAboutCode(currentDetail(), codeContext(st.composer, question));
}
