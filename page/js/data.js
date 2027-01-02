import {
  CACHE,
  CLIPBOARD_CHECK_SECONDS,
  NOTIFICATIONS_REFRESH_MINUTES,
  OPENED_LINK_RETRY_SECONDS,
  PREFETCH,
  SERVER,
  SMALL_FILES,
  SMALL_LINES,
} from "./config.js";
import { $, payloadOf, store } from "./util.js";
import {
  REPOS,
  currentDetail,
  listKey,
  repoOf,
  setRepos,
  st,
} from "./state.js";
import { applyFileGroups } from "./group-actions.js";
import { markPullRead } from "./actions.js";
import { dropPostedDrafts } from "./polish.js";
import { pullHash } from "./router.js";
import { forgetDismissed, renderClipboard } from "./views/clipboard.js";
import { renderTop } from "./views/top-bar.js";
import { keepingPlace } from "./views/diff.js";
import { renderDetail } from "./views/pull-detail.js";
import { render } from "./views/render.js";
import { toast } from "./views/toast.js";
import { searchPulls } from "./search.js";

let unwatchList = null,
  unwatchDetail = null,
  unwatchNotifs = null;
export function watchCurrent() {
  if (!st.mcp) return;
  searchPulls();
  if (!unwatchNotifs) {
    st.notifs.loading = true;
    unwatchNotifs = st.mcp.watchTool(
      SERVER,
      "list_notifications",
      {},
      onNotifs,
      {
        cache: CACHE,
        refetchInterval: NOTIFICATIONS_REFRESH_MINUTES * 60000,
      }
    );
  }
  const repo = repoOf(st.repoKey).repo;
  const list = listKey(repo);
  if (!repo) {
    unwatchList?.();
    unwatchList = null;
  } else if (unwatchList?.list !== list) {
    unwatchList?.();
    const entry = (st.lists[list] ||= {});
    entry.loading = true;
    const un = st.mcp.watchTool(
      SERVER,
      "list_pull_requests",
      listArguments(repo, st.listState),
      (ev) => onList(repo, list, ev),
      {
        cache: CACHE,
        refetchInterval: 120000,
      }
    );
    unwatchList = Object.assign(un, { list });
  }
  const key = st.view ? `${repo}#${st.view.number}` : null;
  if (unwatchDetail?.key !== key) {
    unwatchDetail?.();
    unwatchDetail = null;
    if (key) {
      const entry = (st.details[key] ||= {});
      entry.loading = true;
      const un = st.mcp.watchTool(
        SERVER,
        "get_pull_request",
        { repo, number: st.view.number },
        (ev) => onDetail(key, ev),
        { cache: CACHE, refetchInterval: 120000 }
      );
      unwatchDetail = Object.assign(un, { key });
    }
  }
}
// The open list leaves the state out, so it keeps the cache of the pages that didn't have the other one.
export const listArguments = (repo, state) =>
  state === "open" ? { repo } : { repo, state };
const fetchPage = async (list, after) => {
  const { repo, state } = st.lists[list].data;
  const page = payloadOf(
    await st.mcp.callTool(SERVER, "list_pull_requests", {
      ...listArguments(repo, state),
      after,
    })
  );
  mergeAvatars(page.avatars);
  return page;
};
export async function loadOlderPulls() {
  const list = listKey(repoOf(st.repoKey).repo);
  const newest = st.lists[list]?.data;
  const older = (st.older[list] ||= {
    pages: [],
    endCursor: newest.end_cursor,
  });
  if (older.loading) return;
  older.loading = true;
  older.error = null;
  render();
  try {
    const page = await fetchPage(list, older.endCursor);
    older.pages = [...older.pages, page.pulls];
    older.endCursor = page.end_cursor;
  } catch (e) {
    older.error = e;
  }
  older.loading = false;
  if (list === listKey(repoOf(st.repoKey).repo)) render();
}
// The older pages follow the newest one when it changes: read again from its end, as many as were loaded.
async function reloadOlderPulls(list) {
  const older = st.older[list];
  if (!older || older.loading) return;
  const before = older.pages;
  const pages = [];
  let endCursor = st.lists[list].data.end_cursor;
  try {
    while (endCursor && pages.length < before.length) {
      const page = await fetchPage(list, endCursor);
      pages.push(page.pulls);
      endCursor = page.end_cursor;
    }
  } catch {
    return; // The pages already on screen stay, and the next refresh tries again.
  }
  // Load more was clicked meanwhile: its page goes on from the previous ones.
  if (older.loading || older.pages !== before) return;
  Object.assign(older, { pages, endCursor });
  if (list === listKey(repoOf(st.repoKey).repo)) render();
}
// The watches replay their cache, which can be older than what the quick check already loaded.
const isOlder = (entry, { result }) =>
  !!entry.data && result.cache?.storedAt < entry.at;
export function onList(repo, list, ev) {
  const entry = (st.lists[list] ||= {});
  if (ev.type === "data" && isOlder(entry, ev)) {
    entry.loading = !!ev.result.cache.revalidating;
  } else if (ev.type === "data") {
    const data = payloadOf(ev.result);
    entry.data = data;
    entry.error = null;
    st.hostDown = false;
    entry.at = ev.result.cache?.storedAt ?? Date.now();
    entry.loading = !!ev.result.cache?.revalidating;
    mergeAvatars(data.avatars);
    const slim = { ...data, avatars: undefined };
    store.set("list:" + list, { data: slim, at: entry.at });
    if (!entry.loading) reloadOlderPulls(list);
    if (!entry.loading && list === repo) prefetch(repo, data);
  } else {
    entry.loading = false;
    entry.error = ev.error;
    if (isDenial(ev.error)) st.hostDown = true;
  }
  if (list === listKey(repoOf(st.repoKey).repo)) render();
}
export function onNotifs(ev) {
  const entry = st.notifs;
  if (ev.type === "data") {
    const data = payloadOf(ev.result);
    entry.data = data;
    entry.error = null;
    entry.at = ev.result.cache?.storedAt ?? Date.now();
    entry.loading = !!ev.result.cache?.revalidating;
    mergeAvatars(data.avatars);
    store.set("notifications", {
      data: { ...data, avatars: undefined },
      at: entry.at,
    });
  } else {
    entry.loading = false;
    entry.error = ev.error;
  }
  if (st.section === "notifications" && !st.view) render();
  else renderTop();
}
export function onDetail(key, ev) {
  const entry = (st.details[key] ||= {});
  const before = entry.data;
  if (ev.type === "data" && isOlder(entry, ev)) {
    entry.loading = !!ev.result.cache.revalidating;
  } else if (ev.type === "data") {
    const data = payloadOf(ev.result);
    const isSame = JSON.stringify(before) === JSON.stringify(data);
    entry.error = null;
    entry.at = ev.result.cache?.storedAt ?? Date.now();
    entry.loading = !!ev.result.cache?.revalidating;
    // Nothing to draw again under someone who is reading or writing.
    if (isSame && isOnScreen(key) && $("files-head")) {
      renderTop();
      return;
    }
    entry.data = data;
    mergeAvatars(entry.data.avatars);
    dropAgreedViewed(entry.data);
    dropPostedDrafts(entry.data);
  } else {
    entry.loading = false;
    entry.error = ev.error;
  }
  if (!isOnScreen(key)) return;
  if (isReadingFiles()) keepingPlace(renderDetail);
  else renderDetail();
  readCurrentPull();
  if (before && before.head_sha !== entry.data.head_sha)
    toast("New commits were pushed: the page now shows them.");
}
const isOnScreen = (key) =>
  !!st.view && key === `${repoOf(st.view.repoKey).repo}#${st.view.number}`;
// The bar above the files is stuck at the top: something new in the timeline must not move them.
function isReadingFiles() {
  const head = $("files-head");
  if (!head) return false;
  const stuckAt = parseFloat(getComputedStyle(head).top) || 0;
  return head.getBoundingClientRect().top <= stuckAt + 1;
}
function dropAgreedViewed(d) {
  for (const f of d.files) {
    const key = `${d.repo}#${d.number}:${f.path}`;
    if (st.viewedNow.get(key) === (f.viewed_state === "VIEWED"))
      st.viewedNow.delete(key);
  }
}
// Like GitHub, seeing a pull request marks it as read; one loaded in a hidden page waits until it is seen.
export function readCurrentPull() {
  if (!st.view || document.visibilityState !== "visible") return;
  const d = currentDetail();
  if (d) markPullRead(d.repo, d);
}

let clipboardCheckedAt = 0;
let clipboardOff = false;
export async function checkClipboard() {
  if (
    !st.mcp ||
    clipboardOff ||
    document.visibilityState !== "visible" ||
    Date.now() - clipboardCheckedAt < CLIPBOARD_CHECK_SECONDS * 1000
  )
    return;
  clipboardCheckedAt = Date.now();
  try {
    const { pull, avatars } = payloadOf(
      await st.mcp.callTool(SERVER, "get_clipboard_pull_request", {})
    );
    mergeAvatars(avatars);
    const changed = JSON.stringify(pull) !== JSON.stringify(st.clipboard);
    st.clipboard = pull ?? null;
    forgetDismissed();
    if (changed) renderClipboard();
  } catch (e) {
    // A server without the tool, or a page not allowed to call it, won't answer later either.
    clipboardOff = isDenial(e) || /Unknown tool/.test(e?.message);
  }
}
let followingLinks = false;
let openedLinksOff = false;
// A pull request link clicked in another app brings this page up; the local server then says which one it was.
export async function followOpenedLinks() {
  if (followingLinks || !st.mcp) return;
  followingLinks = true;
  while (!openedLinksOff && document.visibilityState === "visible")
    await showNextOpenedLink();
  followingLinks = false;
}
async function showNextOpenedLink() {
  try {
    const { pull } = payloadOf(
      await st.mcp.callTool(
        SERVER,
        "wait_for_opened_link",
        { after: store.get("openedLink", 0) },
        { cache: false }
      )
    );
    // Hidden meanwhile: the link stays with the server for the page that comes on screen.
    if (!pull || document.visibilityState !== "visible") return;
    if (pull.opened_at <= store.get("openedLink", 0)) return;
    store.set("openedLink", pull.opened_at);
    const hash = pullHash(pull.repo, pull.number);
    if (hash) location.hash = hash.slice(1);
  } catch (e) {
    openedLinksOff = isDenial(e) || /Unknown tool/.test(e?.message);
    if (!openedLinksOff)
      await new Promise((resolve) =>
        setTimeout(resolve, OPENED_LINK_RETRY_SECONDS * 1000)
      );
  }
}
export function mergeAvatars(av) {
  if (!av) return;
  let changed = false;
  for (const [k, v] of Object.entries(av))
    if (st.avatars[k] !== v && /^data:image\//.test(v)) {
      st.avatars[k] = v;
      changed = true;
    }
  if (changed) store.set("avatars", st.avatars);
}
export const isDenial = (e) =>
  [
    "server_not_connected",
    "not_granted",
    "capability_disabled",
    "held_export",
    "not_in_manifest",
    "blocked_by_policy",
  ].includes(e?.code);

let prefetching = false;
const prefetched = new Map(); // "repo#n" -> updated_at the pull request was fetched ahead at
async function prefetch(repo, data) {
  if (prefetching || !st.mcp) return;
  prefetching = true;
  const todo = data.pulls
    .filter((p) => isSmall(p) && !p.is_draft && p.author !== data.viewer)
    .slice(0, PREFETCH)
    .filter((p) => prefetched.get(`${repo}#${p.number}`) !== p.updated_at);
  for (const p of todo) {
    try {
      await st.mcp.callTool(
        SERVER,
        "get_pull_request",
        { repo, number: p.number },
        { cache: { staleTime: 60000, gcTime: CACHE.gcTime } }
      );
      prefetched.set(`${repo}#${p.number}`, p.updated_at);
    } catch {}
  }
  prefetching = false;
}
const isSmall = (p) =>
  p.additions + p.deletions <= SMALL_LINES && p.changed_files <= SMALL_FILES;
export function onRepos(ev) {
  if (ev.type !== "data") {
    if (isDenial(ev.error)) st.hostDown = true;
    st.reposError = ev.error;
    render();
    return;
  }
  const { repos, can_edit, file_groups } = payloadOf(ev.result);
  st.reposError = null;
  st.reposLoaded = true;
  st.canEditRepos = !!can_edit;
  st.canEditGroups = file_groups !== undefined;
  applyFileGroups(file_groups ?? null);
  applyRepos(repos);
}
export function applyRepos(repos) {
  if (JSON.stringify(repos) !== JSON.stringify(REPOS.map((r) => r.repo))) {
    const before = repoOf(st.repoKey).repo;
    setRepos(repos);
    // By repository: its key changes when another one of the same name comes or goes.
    const found = REPOS.find((r) => r.repo === before);
    st.repoKey = (found ?? REPOS[0])?.key ?? null;
    store.set("repo", st.repoKey);
    if (st.view) {
      st.view = found ? { ...st.view, repoKey: found.key } : null;
      history.replaceState(
        null,
        "",
        found ? `#pr-${found.key}-${st.view.number}` : `#${st.repoKey ?? ""}`
      );
    }
    if (!repos.includes(st.notifRepo)) st.notifRepo = "all";
    watchCurrent();
  }
  render();
}
