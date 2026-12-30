import {
  NOTIFICATION_CALLS_AT_ONCE,
  PROMPT_MAX_CHARS,
  SERVER,
  SNIPPET_MAX_CHARS,
} from "./config.js";
import { listArguments } from "./data.js";
import { payloadOf } from "./util.js";
import {
  currentDetail,
  isPullUnread,
  isUnread,
  pullFromLists,
  st,
} from "./state.js";
import { askNote, toast } from "./views/toast.js";
import { render } from "./views/render.js";
import { renderTop } from "./views/top-bar.js";
import { renderReactions } from "./views/reactions.js";

export async function approve(repo, number, body = "", comments = []) {
  return review(repo, number, "APPROVE", body, comments);
}
export async function review(repo, number, event, body, comments) {
  const id = `${repo}#${number}`;
  st.approving.add(id);
  render();
  try {
    const res = await st.mcp.callTool(SERVER, "submit_review", {
      repo,
      number,
      event,
      body,
      comments,
    });
    const out = payloadOf(res);
    if (event === "APPROVE") {
      st.approvedNow.add(id);
      st.celebrate = id;
      setTimeout(() => {
        if (st.celebrate === id) st.celebrate = null;
      }, 1500);
    }
    toast(
      `${
        event === "APPROVE"
          ? "Approved"
          : event === "COMMENT"
          ? "Commented on"
          : "Requested changes on"
      } #${number}`,
      out?.url
    );
    const pull = pullFromLists(repo, number);
    if (pull) markPullRead(repo, pull);
    refresh(repo, number);
    return true;
  } catch (e) {
    toast(errorText(e, "submit the review"));
    return false;
  } finally {
    st.approving.delete(id);
    render();
  }
}
export const markRead = (n) => markAllRead([n]);
export function markAllRead(notifications) {
  return markThreads(
    notifications.filter(isUnread),
    st.readNow,
    "mark_notification_read",
    "mark it as read"
  );
}
export function markPullRead(repo, p) {
  if (!isPullUnread(repo, p) || !st.mcp) return;
  const key = `${repo}#${p.number}`;
  const before = st.readPulls.get(key);
  st.readPulls.set(key, p.updated_at);
  const inInbox = st.notifs.data?.notifications.find(
    (n) => n.repo === repo && n.type === "PullRequest" && n.number === p.number
  );
  if (inInbox) st.readNow.set(inInbox.id, inInbox.updated_at);
  renderTop();
  st.mcp
    .callTool(SERVER, "mark_pull_request_read", { repo, number: p.number })
    .catch((e) => {
      st.readPulls.set(key, before);
      if (inInbox) st.readNow.delete(inInbox.id);
      toast(errorText(e, "mark it as read"));
      renderTop();
    });
}
export const markDone = (n) => markAllDone([n]);
export function markAllDone(notifications) {
  return markThreads(
    notifications,
    st.doneNow,
    "mark_notification_done",
    "mark it as done"
  );
}
export async function unsubscribeAll(notifications) {
  const subscribable = notifications.filter((n) => n.number);
  if (!subscribable.length) {
    toast("Only pull requests and issues can be unsubscribed from.");
    return;
  }
  const failures = await callForThreads(
    "unsubscribe_notification",
    subscribable
  );
  if (failures.length) {
    toastFailures(failures, subscribable.length, "unsubscribe");
    return;
  }
  toast(
    `Unsubscribed from ${subscribable.length}. You are still notified when mentioned or taking part.`
  );
}
// Shows the marks right away, and takes back those GitHub refuses.
async function markThreads(notifications, marks, tool, what) {
  if (!st.mcp) return;
  for (const n of notifications) marks.set(n.id, n.updated_at);
  render();
  const failures = await callForThreads(tool, notifications);
  if (!failures.length) return;
  for (const { notification } of failures) marks.delete(notification.id);
  toastFailures(failures, notifications.length, what);
  render();
}
async function callForThreads(tool, notifications) {
  const waiting = [...notifications];
  const failures = [];
  const callNext = async () => {
    while (waiting.length) {
      const notification = waiting.shift();
      try {
        await st.mcp.callTool(SERVER, tool, { thread_id: notification.id });
      } catch (error) {
        failures.push({ notification, error });
      }
    }
  };
  await Promise.all(
    Array.from({ length: NOTIFICATION_CALLS_AT_ONCE }, callNext)
  );
  return failures;
}
function toastFailures(failures, total, what) {
  const text = errorText(failures[0].error, what);
  toast(total === 1 ? text : `${failures.length} of ${total} failed. ${text}`);
}
export async function mergePull(d, method) {
  const id = `${d.repo}#${d.number}`;
  st.mergeStep = null;
  st.merging.add(id);
  render();
  try {
    await st.mcp.callTool(SERVER, "merge_pull_request", {
      repo: d.repo,
      number: d.number,
      method,
      head_sha: d.head_sha,
    });
    toast(`Merged #${d.number} into ${d.base}`, d.url);
    refresh(d.repo, d.number);
  } catch (e) {
    toast(errorText(e, "merge it"));
  } finally {
    st.merging.delete(id);
    render();
  }
}
export function refresh(repo, number) {
  if (!st.mcp) return;
  for (const state of ["open", "closed"])
    st.mcp
      .invalidate(SERVER, "list_pull_requests", listArguments(repo, state))
      .catch(() => {});
  if (number) refreshPull(repo, number);
}
export function refreshPull(repo, number) {
  st.mcp
    .invalidate(SERVER, "get_pull_request", { repo, number })
    .catch(() => {});
}

// Publishes a comment or a reply right away. Returns whether it was sent, so the caller can clear the box.
export async function sendComment(tool, args, key) {
  const d = currentDetail();
  st.busy.add(key);
  render();
  try {
    const out = payloadOf(await st.mcp.callTool(SERVER, tool, args));
    toast(`Commented on #${d.number}`, out?.url);
    refreshPull(d.repo, d.number);
    return true;
  } catch (e) {
    toast(errorText(e, "send the comment"));
    return false;
  } finally {
    st.busy.delete(key);
    render();
  }
}
export async function updateComment(subject, body, key) {
  const d = currentDetail();
  st.busy.add(key);
  render();
  try {
    const saved = payloadOf(
      await st.mcp.callTool(SERVER, "update_comment", {
        comment_id: subject.id,
        body,
        previous_body: subject.body,
      })
    );
    Object.assign(subject, saved);
    refreshPull(d.repo, d.number);
    return true;
  } catch (e) {
    toast(errorText(e, "save it"));
    return false;
  } finally {
    st.busy.delete(key);
  }
}
export async function deleteComment(subject) {
  const d = currentDetail();
  try {
    await st.mcp.callTool(SERVER, "delete_comment", {
      comment_id: subject.id,
    });
    d.timeline = d.timeline.filter((item) => item.id !== subject.id);
    for (const thread of d.threads)
      thread.comments = thread.comments.filter((c) => c.id !== subject.id);
    d.threads = d.threads.filter((thread) => thread.comments.length);
    refreshPull(d.repo, d.number);
    render();
  } catch (e) {
    toast(errorText(e, "delete it"));
  }
}
export async function setThreadResolved(thread, resolved) {
  const d = currentDetail();
  thread.resolved = resolved;
  render();
  try {
    await st.mcp.callTool(SERVER, "set_thread_resolved", {
      thread_id: thread.id,
      resolved,
    });
    refreshPull(d.repo, d.number);
  } catch (e) {
    thread.resolved = !resolved;
    toast(errorText(e, resolved ? "resolve it" : "unresolve it"));
    render();
  }
}
export async function setReaction(subject, content, reacted) {
  const d = currentDetail();
  const before = subject.reactions;
  subject.reactions = withReaction(before, content, reacted, d.viewer);
  renderReactions(subject);
  try {
    await st.mcp.callTool(SERVER, "set_reaction", {
      subject_id: subject.id,
      content,
      reacted,
    });
    refreshPull(d.repo, d.number);
  } catch (e) {
    subject.reactions = before;
    toast(errorText(e, "save the reaction"));
    renderReactions(subject);
  }
}
function withReaction(reactions, content, reacted, viewer) {
  const old = reactions.find((r) => r.content === content);
  const who = (old?.who ?? []).filter((login) => login !== viewer);
  const updated = {
    content,
    count: (old?.count ?? 0) + (reacted ? 1 : -1),
    mine: reacted,
    who: reacted ? [...who, viewer] : who,
  };
  return (
    old
      ? reactions.map((r) => (r === old ? updated : r))
      : [...reactions, updated]
  ).filter((r) => r.count > 0);
}
export async function setFileViewed(d, path, viewed) {
  const key = `${d.repo}#${d.number}:${path}`;
  st.viewedNow.set(key, viewed);
  try {
    await st.mcp.callTool(SERVER, "set_file_viewed", {
      pull_request_id: d.id,
      path,
      viewed,
    });
    refreshPullSoon(d);
    return true;
  } catch (e) {
    st.viewedNow.delete(key);
    toast(errorText(e, "save the viewed mark"));
    return false;
  }
}
// Files are often marked one after the other: one refresh after the last is enough.
let refreshTimer;
function refreshPullSoon(d) {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => refreshPull(d.repo, d.number), 2000);
}
export async function renderMarkdown(repo, text) {
  const res = await st.mcp.callTool(SERVER, "render_markdown", { repo, text });
  return payloadOf(res).html;
}
export function errorText(e, what) {
  switch (e?.code) {
    case "cancelled":
      return `Cancelled: the app's confirmation was declined, so nothing was sent.`;
    case "server_not_connected":
      return `The local github-prs server isn't running, so it couldn't ${what}.`;
    case "tool_error":
      return /Unknown tool/.test(e.message)
        ? `Your github-prs server is older than this page: run install.sh again, then restart the app.`
        : `GitHub refused it: ${e.message}`;
    case "server_unavailable":
    case "upstream_error":
      return `No clear answer from GitHub: check the PR before trying again.`;
    default:
      return `Couldn't ${what} (${e?.code || "error"}).`;
  }
}
// Room for the sentences and fences around the code and the thread.
const CONTEXT_MARGIN = 600;
// The server finds the sessions already started for a PR by the start of this text (findClaudeSession in server/local/claude-sessions.mjs): change both together.
function askPrompt(d) {
  return `I'm reviewing pull request ${d.repo}#${d.number} "${d.title}" (${d.url}), branch ${d.head} into ${d.base}. Read it with the github-prs tool get_pull_request (repo "${d.repo}", number ${d.number}) and answer my questions about it.\n\n`;
}
// R10 is line 10 of the new version, L10 of the old one, as on GitHub.
function aboutCodeText({ path, range, snippet, question }) {
  const where = range
    ? `${path}, ${range} (R: line in the new version, L: in the old one)`
    : `the file ${path}`;
  const code = snippet
    ? `\n\n${fenced(snippet.slice(0, SNIPPET_MAX_CHARS), "diff")}`
    : "";
  return `This is about ${where}:${code}\n\n${question}`;
}
function fenced(text, language = "") {
  const longest = Math.max(
    2,
    ...(text.match(/`+/g) ?? []).map((run) => run.length)
  );
  const fence = "`".repeat(longest + 1);
  return `${fence}${language}\n${text}\n${fence}`;
}
export const askClaude = (d) => openClaude(d, { prompt: askPrompt(d) });
export const askClaudeAboutCode = (d, code) =>
  askClaudeAbout(d, aboutCodeText(code));
export const askClaudeAboutText = (d, source, quote) =>
  askClaudeAbout(
    d,
    `This is about this part of ${source}:\n\n${quote.slice(
      0,
      SNIPPET_MAX_CHARS
    )}\n\n`
  );
const askClaudeAbout = (d, about) =>
  openClaude(d, {
    prompt: askPrompt(d) + about,
    followUp: `A follow-up on ${d.repo}#${d.number}. ${about}`,
  });
// Only a session can open the app's panels, with this tool of its own: no link to the app does.
export function viewInClaude(d, path) {
  const request = `Show me ${path} beside this chat, without reading the pull request yet: call mcp__ccd_view__show_pane with pane "diff" and path "${path}". Then wait for my questions.`;
  askNote("Checking the branch out for Claude…");
  return openClaude(d, {
    prompt: askPrompt(d) + request,
    followUp: `About ${d.repo}#${d.number}. If this session isn't on its branch, ${d.head}, move to a worktree of it first (EnterWorktree). ${request}`,
    checkOut: true,
  });
}
// Returns whether Claude has it. `context` holds texts, {code} and {quote}: the last two are cut to fit, the draft never is.
export async function askClaudeToPolish(d, { context, draft, whenReady }) {
  const request = `Here is my draft:\n\n${fenced(
    draft,
    "markdown"
  )}\n\nCan you make it more coherent, better organized and more concise, without losing content? Keep my tone, and don't add anything I didn't say. Show me the result, then tell me separately if I missed or misread something in this pull request. ${whenReady}`;
  const room =
    PROMPT_MAX_CHARS - askPrompt(d).length - request.length - CONTEXT_MARGIN;
  if (room < 0) {
    askNote("This draft is too long to hand to Claude Code: copy it instead.");
    return false;
  }
  const about = context.map((part) => contextText(part, room)).filter(Boolean);
  return askClaudeAbout(d, [...about, request].join("\n\n"));
}
// The end is what a thread's reply is about: its latest comments, and the lines it was left on.
function contextText(part, room) {
  if (typeof part === "string") return part;
  if (part.code) return fenced(part.code.slice(-Math.floor(room / 3)), "diff");
  if (!part.quote) return "";
  return `The thread so far:\n\n${fenced(
    part.quote.slice(-Math.floor(room / 2))
  )}`;
}
// The page's sandbox can't follow a claude:// link, so the local server opens it; an older server falls back to the clipboard.
async function openClaude(d, { prompt, followUp, checkOut }) {
  try {
    const res = await st.mcp.callTool(SERVER, "open_claude_code", {
      repo: d.repo,
      number: d.number,
      prompt,
      ...(followUp && { follow_up: followUp }),
      ...(checkOut && { check_out: true }),
    });
    askNote(openedNote(payloadOf(res)));
    return true;
  } catch {
    const copied = await navigator.clipboard.writeText(prompt).then(
      () => true,
      () => false
    );
    askNote(
      copied
        ? "Couldn't open Claude: the prompt is copied, paste it in a new chat."
        : "Couldn't open Claude or copy the prompt."
    );
    return copied;
  }
}
function openedNote({ folder, session, copied, pasted } = {}) {
  const nextStep = pasted
    ? "Your message is there: press Send. "
    : copied
    ? "Press ⌘V there to paste your message. "
    : "";
  if (session)
    return `${nextStep}Reopened ${
      session.title ? `“${session.title}”` : "your session"
    }.`;
  return folder
    ? `Opening Claude Code in ${folder
        .split("/")
        .pop()}: confirm the folder, then press Send.`
    : "Opened Claude Code (no local clone found): press Send there.";
}
