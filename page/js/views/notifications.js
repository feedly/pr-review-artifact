import { REASON2TEXT } from "../config.js";
import { $, ago, esc, keepingFocus } from "../util.js";
import { REPOS, isDone, isUnread, st } from "../state.js";
import { notificationHref } from "../router.js";
import { isDenial } from "../data.js";
import { errorText } from "../actions.js";
import { icon } from "./icons.js";
import {
  REVIEW_VERBS,
  avatar,
  repoColor,
  setupNotice,
  sizeBadge,
} from "./components.js";

export function visibleNotifications(data) {
  const q = st.query.trim().toLowerCase();
  return data.notifications.filter((n) => {
    if (isDone(n)) return false;
    if (st.notifFilter === "unread" && !isUnread(n)) return false;
    if (st.notifRepo !== "all" && n.repo !== st.notifRepo) return false;
    if (!q) return true;
    return `${n.title} ${n.repo} #${n.number ?? ""} ${
      n.subject?.author ?? ""
    } ${REASON2TEXT[n.reason] ?? n.reason}`
      .toLowerCase()
      .includes(q);
  });
}
// Only what is on screen: a filter must not hide something about to be marked.
export const selectedNotifications = () =>
  visibleNotifications(st.notifs.data).filter((n) =>
    st.selectedNotifs.has(n.id)
  );
export const renderNotifications = () => keepingFocus(renderNotificationsNow);
function renderNotificationsNow() {
  const entry = st.notifs;
  const data = entry.data;
  const main = $("main");
  let html = setupNotice();
  html += `<div class="bar"><input type="search" id="q" placeholder="Filter by title, repository, author or #number" value="${esc(
    st.query
  )}" aria-label="Filter notifications">
    <div class="tabs" role="group" aria-label="Show">${[
      ["all", "All"],
      ["unread", "Unread"],
    ]
      .map(
        ([k, t]) =>
          `<button data-notif-filter="${k}" aria-pressed="${
            st.notifFilter === k
          }">${t}</button>`
      )
      .join("")}</div>
    ${data ? repoChips(data) : ""}</div>`;
  if (!data) {
    html +=
      entry.error && !entry.loading
        ? `<p class="note">${esc(
            errorText(entry.error, "load notifications")
          )}</p>`
        : `<p class="note"><span class="spin"></span> Loading notifications…</p>`;
    main.innerHTML = html;
    return;
  }
  if (entry.error && !isDenial(entry.error))
    html += `<div class="notice">${esc(
      errorText(entry.error, "refresh")
    )} Showing the last saved copy.</div>`;
  const items = visibleNotifications(data);
  const selected = selectedNotifications();
  html += `<div class="list">${listHead(items, selected)}`;
  html += items.length
    ? items.map((n) => notificationRow(n, data.viewer)).join("")
    : `<div class="empty">${
        st.notifFilter === "unread" ? "All caught up." : "Nothing here."
      }</div>`;
  main.innerHTML = html + "</div>";
  const pickAll = main.querySelector('[data-notif-select="all"]');
  pickAll.indeterminate = selected.length > 0 && selected.length < items.length;
}
function listHead(items, selected) {
  const unread = items.filter(isUnread).length;
  const all = items.length > 0 && selected.length === items.length;
  const summary = `${items.length} notification${
    items.length === 1 ? "" : "s"
  }${unread ? ` · ${unread} unread` : ""}`;
  return `<div class="list-head nhead">${pickBox(
    "all",
    all,
    "Select all notifications"
  )}<span>${selected.length ? `${selected.length} selected` : summary}</span>${
    selected.length ? selectionButtons(selected) : ""
  }</div>`;
}
function selectionButtons(selected) {
  const button = (action, iconName, text, disabled) =>
    `<button data-selection="${action}"${disabled ? " disabled" : ""}>${icon(
      iconName
    )}${text}</button>`;
  return `<span class="picked">${button("done", "check", "Done")}${button(
    "read",
    "eye",
    "Mark as read",
    !selected.some(isUnread)
  )}${button("unsubscribe", "bellSlash", "Unsubscribe")}</span>`;
}
function pickBox(id, checked, label) {
  return `<label class="pick"><input type="checkbox" data-notif-select="${esc(
    id
  )}" aria-label="${esc(label)}"${checked ? " checked" : ""}></label>`;
}
function repoChips(data) {
  if (REPOS.length < 2) return "";
  const unreadOf = (repo) =>
    data.notifications.filter(
      (n) => n.repo === repo && isUnread(n) && !isDone(n)
    ).length;
  const chip = (key, text, color, count) =>
    `<button data-notif-repo="${esc(key)}" aria-pressed="${
      st.notifRepo === key
    }" style="--rc:${color}">${color ? `<span class="rdot"></span>` : ""}${esc(
      text
    )}${count ? `<span class="n">${count}</span>` : ""}</button>`;
  return `<div class="chips" role="group" aria-label="Repository">${chip(
    "all",
    "All repositories",
    "",
    0
  )}${REPOS.map((r) =>
    chip(r.repo, r.name, repoColor(r.repo), unreadOf(r.repo))
  ).join("")}</div>`;
}
function notificationRow(n, viewer) {
  const s = n.subject;
  const unread = isUnread(n);
  const repoName = n.repo.split("/")[1];
  const size = s && s.additions != null ? sizeBadge(s) : "";
  const others = s ? s.participants.filter((login) => login !== s.author) : [];
  const faces = `<span class="faces">${others
    .slice(0, 4)
    .map(
      (login) =>
        `<span class="face" title="${esc(login)}">${avatar(login)}</span>`
    )
    .join("")}</span>`;
  const fresh = s?.new_activity
    ? `<span class="newc" title="${s.new_activity} comment${
        s.new_activity === 1 ? "" : "s"
      } or review${
        s.new_activity === 1 ? "" : "s"
      } by others since you last read it">+${s.new_activity}</span>`
    : `<span class="newc"></span>`;
  return `<div class="row nrow ${
    unread ? "unread" : ""
  }" style="--rc:${repoColor(n.repo)}">
    <span class="ndot" ${
      unread ? `role="img" aria-label="Unread"` : ""
    }></span>${pickBox(
    n.id,
    st.selectedNotifs.has(n.id),
    `Select ${n.title}`
  )}<span class="sicon ${subjectTone(n)}" title="${esc(
    subjectStateText(n)
  )}">${icon(subjectIcon(n))}</span>${s ? avatar(s.author) : "<span></span>"}
    <div><div class="meta"><span><span class="nrepo">${esc(repoName)}</span>${
    n.number ? ` #${n.number}` : ""
  }${s ? ` · ${esc(s.author)}` : ""}</span>${size}${latestSnippet(
    s,
    viewer
  )}</div>
      <div class="tl"><a class="ttl" href="${esc(
        notificationHref(n)
      )}" data-notif="${esc(n.id)}" title="${esc(n.title)}">${esc(
    n.title
  )}</a></div></div>
    <div class="acts">${fresh}<span class="reason">${esc(
    REASON2TEXT[n.reason] ?? n.reason
  )}</span>${faces}<span class="when" title="${esc(n.updated_at)}">${ago(
    n.updated_at
  )}</span>
      <span class="nacts">${
        unread
          ? `<button data-notif-read="${esc(
              n.id
            )}" title="Mark as read" aria-label="Mark as read">${icon(
              "eye"
            )}</button>`
          : ""
      }<button data-notif-done="${esc(
    n.id
  )}" title="Done: remove from the inbox" aria-label="Mark as done">${icon(
    "check"
  )}</button></span></div></div>`;
}
function latestSnippet(s, viewer) {
  const latest = s?.latest;
  if (!latest) return "";
  const who = latest.author === viewer ? "You" : latest.author;
  const verb =
    latest.kind === "review"
      ? (REVIEW_VERBS[latest.state] || "reviewed").replace(" these changes", "")
      : "";
  const text = latest.text
    ? `${verb ? `${verb}: ` : ""}${latest.text}`
    : verb || "commented";
  return `<span class="snip">${avatar(latest.author, "xs")}<b>${esc(
    who
  )}</b> ${esc(text)}</span>`;
}
function subjectIcon(n) {
  if (n.type === "PullRequest")
    return n.subject?.state === "MERGED"
      ? "merged"
      : n.subject?.state === "CLOSED"
      ? "prClosed"
      : "pr";
  if (n.type === "Issue")
    return n.subject?.state === "CLOSED" ? "check" : "issue";
  if (n.type === "CheckSuite")
    return /fail|cancel/i.test(n.title) ? "x" : "check";
  return "bell";
}
function subjectTone(n) {
  const state = n.subject?.state;
  if (n.type === "PullRequest")
    return n.subject?.is_draft && state === "OPEN"
      ? "s-draft"
      : state === "MERGED"
      ? "s-merged"
      : state === "CLOSED"
      ? "s-closed"
      : state
      ? "s-open"
      : "s-other";
  if (n.type === "Issue")
    return state === "CLOSED" ? "s-merged" : state ? "s-open" : "s-other";
  if (n.type === "CheckSuite")
    return /fail|cancel/i.test(n.title) ? "s-closed" : "s-open";
  return "s-other";
}
function subjectStateText(n) {
  const state = n.subject?.state;
  const kind =
    n.type === "PullRequest"
      ? "pull request"
      : n.type === "Issue"
      ? "issue"
      : n.type === "CheckSuite"
      ? "workflow run"
      : n.type;
  return state
    ? `${
        n.subject.is_draft && state === "OPEN" ? "draft" : state.toLowerCase()
      } ${kind}`
    : kind;
}
