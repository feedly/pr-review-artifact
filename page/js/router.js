import { safeUrl, store } from "./util.js";
import { REPOS, draftKey, emptyPullState, st } from "./state.js";
import { watchCurrent } from "./data.js";
import { markRead } from "./actions.js";
import { forgetJump } from "./views/file-tree.js";
import { render } from "./views/render.js";

export function readHash() {
  const m = location.hash.match(/^#pr-(.+)-(\d+)$/);
  st.view =
    m && REPOS.some((r) => r.key === m[1])
      ? { repoKey: m[1], number: +m[2] }
      : null;
  if (st.view) st.repoKey = st.view.repoKey;
  if (!REPOS.some((r) => r.key === st.repoKey))
    st.repoKey = REPOS[0]?.key ?? null;
  st.stickOpen = false;
  Object.assign(st, emptyPullState());
  forgetJump();
  const lm = location.hash.match(/^#([a-z0-9-]+)$/);
  if (lm && REPOS.some((r) => r.key === lm[1])) {
    st.repoKey = lm[1];
    st.section = "repo";
    st.backTo = null;
  }
  if (location.hash === "#notifications") {
    st.section = "notifications";
    st.backTo = null;
  }
  st.pending = st.view ? store.get(draftKey("inline"), []) : [];
  watchCurrent();
  render();
  if (!st.view) window.scrollTo(0, store.get("scroll:" + scrollKey(), 0));
  else window.scrollTo(0, 0);
}
const scrollKey = () =>
  st.section === "notifications" ? "notifications" : st.repoKey;
export const notificationsActive = () =>
  st.view ? st.backTo === "notifications" : st.section === "notifications";
export function openPr(n) {
  store.set("scroll:" + st.repoKey, window.scrollY);
  location.hash = `pr-${st.repoKey}-${n}`;
}
// Where a pull request opens in this page, or null when its repository isn't one of the tabs.
export function pullHash(repo, number) {
  const found = REPOS.find((r) => r.repo === repo);
  return found ? `#pr-${found.key}-${number}` : null;
}
// A pull request opens in this page; only what the page can't show (CI runs, issues, releases) links to GitHub.
function notificationPrHash(n) {
  return n.type === "PullRequest" && n.number
    ? pullHash(n.repo, n.number)
    : null;
}
export const notificationHref = (n) => notificationPrHash(n) ?? safeUrl(n.url);
export function openFromNotification(n) {
  store.set("scroll:notifications", window.scrollY);
  markRead(n);
  const hash = notificationPrHash(n);
  if (!hash) return false;
  st.backTo = "notifications";
  location.hash = hash.slice(1);
  return true;
}
