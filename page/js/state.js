import { isFoldedAtFirst } from "./file-groups.js";
import { store } from "./util.js";

const keyOf = (name) => name.toLowerCase().replace(/[^a-z0-9-]/g, "-");
// Without its owner, unless another one has the same name.
function toRepos(repos) {
  const shortKeys = repos.map((repo) => keyOf(repo.split("/")[1]));
  const isShared = (key) => shortKeys.filter((k) => k === key).length > 1;
  return repos.map((repo, index) =>
    isShared(shortKeys[index])
      ? { key: keyOf(repo), repo, name: repo }
      : { key: shortKeys[index], repo, name: repo.split("/")[1] }
  );
}
const NO_REPO = { key: null, repo: "", name: "" };
export let REPOS = toRepos(store.get("repos", []));
export const st = {
  stickOpen: false,
  repoKey: store.get("repo", REPOS[0]?.key ?? null),
  reposError: null,
  reposLoaded: false, // whether the server said which repositories are followed
  canEditRepos: false, // false with a server that can't change them
  repoEditor: {
    open: false,
    typed: "",
    saving: false,
    error: null,
    suggestions: null, // [{repo, merged_pulls, commits}]
    loading: false,
    suggestionsFailed: false,
  },
  fileGroups: store.get("file-groups", null), // {colors, groups: [{name, color, fold, paths}]}; null for the defaults
  canEditGroups: false, // false with a server that can't keep them
  groupEditor: { draft: null, error: null, saving: false },
  filter: store.get("filter", "all"),
  query: "",
  lists: {}, // repo -> {data, at, loading, error}
  older: {}, // list key -> {pages, endCursor, loading, error}: the pages after the newest one
  search: null, // {key, repo, state, query, pages, counts, endCursor, loading, error, isUnsupported}, see js/search.js
  details: {}, // "repo#n" -> {data, at, loading, error}
  listState: store.get("list-state", "open"), // "open" or "closed" (merged included)
  density: store.get("density", "comfortable"), // or "compact"
  approving: new Set(),
  merging: new Set(), // "repo#n" being merged
  approvedNow: new Set(),
  mcp: undefined, // undefined while resolving, null when unavailable
  hostDown: false,
  view: null, // {repoKey, number}
  pending: [], // inline comments for the open PR
  avatars: store.get("avatars", {}),
  section: "repo", // "repo" or "notifications"
  backTo: null, // "notifications" when a PR was opened from there
  notifs: {}, // {data, at, loading, error}
  notifFilter: store.get("notif-filter", "all"),
  notifRepo: store.get("notif-repo", "all"),
  readNow: new Map(), // thread id -> updated_at it was read at
  doneNow: new Map(), // thread id -> updated_at it was done at
  selectedNotifs: new Set(), // thread ids
  readPulls: new Map(), // "repo#n" -> updated_at the pull request was read at
  clipboard: null, // the pull request whose link was copied, {repo, number, title, ...}
  clipboardDismissed: store.get("clipboard-dismissed", null), // "repo#n"
  diffView: store.get("diff-view", "unified"), // or "split"
  treeOpen: store.get("tree-open", true),
  commentsOpen: store.get("comments-open", false),
  commentsFilter: store.get("comments-filter", "unresolved"), // or "all", "mine"
  fullReview: store.get("full-review", false), // no bar sticks over the files, see js/views/full-review.js
  viewedNow: new Map(), // "repo#n:path" -> viewed, until GitHub's answer agrees
  busy: new Set(), // keys of the comments being sent
  texts: {}, // what is typed in the comment and reply boxes, so a refresh doesn't lose it
  polishing: [], // drafts handed to Claude Code and not seen on GitHub yet, see js/polish.js
  ...emptyPullState(),
};
// What belongs to the pull request on screen, dropped when another one opens.
export function emptyPullState() {
  return {
    composer: null, // {path, line, side, start_line, start_side}; no line means the whole file
    previews: new Map(), // key of a comment box -> {text, html} it previews, html null while it loads
    applying: null, // {id, place, index}: the suggested change about to be committed
    editing: null, // {id, place}: the comment being edited
    mergeStep: null, // {place: "side" or "end", name: "menu" or "confirm"}
    reactionPicker: null, // id of the comment whose reactions are being picked
    openThreads: new Set(), // resolved threads shown anyway
    openViewed: new Set(), // paths of viewed files opened again
    expansions: new Map(), // the lines shown around the patches, see js/expansion.js
    fileHeights: new Map(), // path -> height its diff last had, see js/views/files-on-scroll.js
    reviewOpen: false, // the review bar is under the pen button, see js/views/review-box.js
    treeFilter: "",
    treeClosed: new Set(), // folders closed in the file tree
  };
}
export const listKey = (repo, state = st.listState) =>
  state === "open" ? repo : `${repo}:${state}`;
// What a search depends on, or null when nothing is searched for.
export const searchKey = () =>
  st.query.trim() &&
  JSON.stringify([
    listKey(repoOf(st.repoKey).repo),
    activeFilter(),
    st.query.trim(),
  ]);
// The search for what is typed now: an earlier one doesn't count.
export const currentSearch = () =>
  st.search && st.search.key === searchKey() ? st.search : null;
// The same, unless the server is too old to search.
export const supportedSearch = () =>
  currentSearch()?.isUnsupported ? null : currentSearch();
// Nothing is left to review on closed pull requests, so that filter only applies to the open ones.
export const activeFilter = () =>
  st.listState === "closed" && st.filter === "todo" ? "all" : st.filter;
// The only writer of REPOS: other modules read it as a live import binding.
export function setRepos(names) {
  REPOS = toRepos(names);
  store.set("repos", names);
}
export const repoOf = (key) =>
  REPOS.find((r) => r.key === key) || REPOS[0] || NO_REPO;
for (const r of REPOS)
  for (const key of [listKey(r.repo, "open"), listKey(r.repo, "closed")]) {
    const c = store.get("list:" + key);
    if (c) st.lists[key] = { data: c.data, at: c.at };
  }
{
  const c = store.get("notifications");
  if (c) st.notifs = { data: c.data, at: c.at };
}

export function draftKey(kind) {
  return `draft:${repoOf(st.view.repoKey).repo}#${st.view.number}:${kind}`;
}
export const isUnread = (n) =>
  n.unread && st.readNow.get(n.id) !== n.updated_at;
export const isDone = (n) => st.doneNow.get(n.id) === n.updated_at;
export const isPullUnread = (repo, p) =>
  p.is_read === false &&
  !(st.readPulls.get(`${repo}#${p.number}`) >= p.updated_at);
export function notificationById(id) {
  return st.notifs.data?.notifications.find((n) => n.id === id);
}
export const isViewed = (d, f) =>
  st.viewedNow.get(`${d.repo}#${d.number}:${f.path}`) ??
  f.viewed_state === "VIEWED";
// Files start open, except the viewed ones and, in a large pull request, those of the kinds to fold.
export const isFileOpen = (d, f) =>
  isViewed(d, f)
    ? st.openViewed.has(f.path)
    : isFoldedAtFirst(d, f)
    ? store.get(draftKey("opened"), []).includes(f.path)
    : !store.get(draftKey("closed"), []).includes(f.path);
export function setFilesOpen(d, files, open) {
  const closed = new Set(store.get(draftKey("closed"), []));
  const opened = new Set(store.get(draftKey("opened"), []));
  for (const f of files) {
    st.openViewed[open ? "add" : "delete"](f.path);
    // A viewed file is closed anyway: if it changes and has to be viewed again, it should be open.
    closed[open || isViewed(d, f) ? "delete" : "add"](f.path);
    opened[open && isFoldedAtFirst(d, f) ? "add" : "delete"](f.path);
  }
  store.set(draftKey("closed"), [...closed]);
  store.set(draftKey("opened"), [...opened]);
}
// The newest page, then the older ones loaded so far. A new pull request shifts the pages, so one can be on two of them.
export function loadedPulls(key) {
  const pages = [
    st.lists[key]?.data?.pulls ?? [],
    ...(st.older[key]?.pages ?? []),
  ];
  return [
    ...new Map(
      pages
        .flat()
        .reverse()
        .map((p) => [p.number, p])
    ).values(),
  ].sort((left, right) => right.number - left.number);
}
export function pullFromLists(repo, number) {
  const found = st.search?.repo === repo ? st.search.pages.flat() : [];
  return ["open", "closed"]
    .flatMap((state) => loadedPulls(listKey(repo, state)))
    .concat(found)
    .find((p) => p.number === number);
}
export function currentDetail() {
  return st.details[`${repoOf(st.view.repoKey).repo}#${st.view.number}`]?.data;
}
