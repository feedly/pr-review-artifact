import { $, ago, esc } from "../util.js";
import { REPOS, isDone, isUnread, listKey, repoOf, st } from "../state.js";
import { notificationsActive } from "../router.js";
import { icon } from "./icons.js";
import { repoColor } from "./components.js";

export function renderTop() {
  const inNotifs = notificationsActive();
  $("repos").innerHTML = REPOS.map(
    (r) =>
      `<button data-repo="${r.key}" aria-pressed="${
        !inNotifs && r.key === st.repoKey
      }" style="--rc:${repoColor(r.repo)}"><span class="rdot"></span>${esc(
        r.name
      )}</button>`
  ).join("");
  showCurrentRepo();
  const unread = (st.notifs.data?.notifications || []).filter(
    (n) => isUnread(n) && !isDone(n)
  ).length;
  const tab = $("notif-tab");
  tab.setAttribute("aria-pressed", String(inNotifs));
  tab.title = "Notifications";
  tab.innerHTML = `${icon("bell")}<span class="nbtn-text">Notifications</span>${
    unread
      ? `<span class="count" aria-label="${unread} unread">${unread}</span>`
      : ""
  }`;
  renderFresh();
}
let shownFresh = null;
// Also called on its own as the time passes: untouched unless its text changed, so its button keeps the focus.
export function renderFresh() {
  const repo = repoOf(st.repoKey).repo;
  const entry = st.view
    ? st.details[`${repo}#${st.view.number}`]
    : st.section === "notifications"
    ? st.notifs
    : st.lists[listKey(repo)];
  const loading = entry?.loading;
  const when = entry?.at
    ? `Updated ${ago(new Date(entry.at).toISOString())}`
    : "";
  const html = `${
    loading
      ? `<span class="spin" aria-hidden="true"></span> <span class="fresh-text">Refreshing…</span>`
      : `<span class="fresh-text">${esc(when)}</span>`
  }${
    st.mcp ? ` <button id="reload" title="${esc(when)}">Refresh</button>` : ""
  }`;
  if (html === shownFresh) return;
  shownFresh = html;
  $("fresh").innerHTML = html;
}
let shownRepoKey = null;
// Once per change of repository, so it doesn't undo a scroll of the tabs.
function showCurrentRepo() {
  const tabs = $("repos");
  const current = tabs.querySelector('[aria-pressed="true"]');
  if (!current || current.dataset.repo === shownRepoKey) return;
  shownRepoKey = current.dataset.repo;
  tabs.scrollLeft =
    current.offsetLeft -
    tabs.offsetLeft -
    (tabs.clientWidth - current.offsetWidth) / 2;
}
