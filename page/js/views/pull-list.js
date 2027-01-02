import { ONE_CLICK_APPROVE_SIZES } from "../config.js";
import { $, ago, esc, keepingFocus } from "../util.js";
import {
  activeFilter,
  currentSearch,
  isPullUnread,
  listKey,
  loadedPulls,
  repoOf,
  st,
  supportedSearch,
} from "../state.js";
import { isDenial } from "../data.js";
import { errorText } from "../actions.js";
import { icon } from "./icons.js";
import {
  REVIEW_VERBS,
  avatar,
  checks,
  decision,
  diffBars,
  label,
  reviewBadge,
  setupNotice,
  sizeBadge,
  sizeOf,
} from "./components.js";

export function visiblePulls(data) {
  const loaded = loadedPulls(listKey(data.repo)).filter(matchesText);
  return withFound(loaded).filter((p) => {
    const mine = p.author === data.viewer;
    const approvedByMe =
      p.reviews.some(
        (r) => r.author === data.viewer && r.state === "APPROVED"
      ) || st.approvedNow.has(`${data.repo}#${p.number}`);
    if (activeFilter() === "todo" && (mine || approvedByMe || p.is_draft))
      return false;
    return activeFilter() !== "mine" || mine;
  });
}
function matchesText(p) {
  const labels = p.labels.map((l) => l.name).join(" ");
  return `${p.title} ${p.author} #${p.number} ${labels} ${p.head}`
    .toLowerCase()
    .includes(st.query.trim().toLowerCase());
}
// GitHub's search only knows whole words, so the loaded ones that match a part of a word, or a name, come with its results.
function withFound(loaded) {
  const found = currentSearch()?.pages.flat() ?? [];
  const numbers = new Set(found.map((p) => p.number));
  const others = loaded.filter((p) => !numbers.has(p.number));
  // GitHub's order stays when nothing is added to it: a sort: in the search can ask for another one.
  return others.length
    ? [...found, ...others].sort((left, right) => right.number - left.number)
    : found;
}
const LIST_FILTERS = {
  open: [
    ["all", "All"],
    ["todo", "To review"],
    ["mine", "Mine"],
  ],
  closed: [
    ["all", "All"],
    ["mine", "Mine"],
  ],
};
function noRepoHtml() {
  if (st.reposError)
    return `<p class="note">${esc(
      errorText(st.reposError, "load your repositories")
    )}</p>`;
  if (st.reposLoaded)
    return `<p class="note">Add a repository above to see its pull requests.</p>`;
  return st.mcp === null
    ? ""
    : `<p class="note"><span class="spin"></span> Loading your repositories…</p>`;
}
export const renderList = () => keepingFocus(renderListNow);
function renderListNow() {
  const repo = repoOf(st.repoKey).repo;
  const entry = st.lists[listKey(repo)] || {};
  const data = entry.data;
  const main = $("main");
  let html = setupNotice();
  if (!repo) {
    main.innerHTML = html + noRepoHtml();
    return;
  }
  html += `<div class="bar"><input type="search" id="q" placeholder="Search all pull requests, or author:, label:, #number" value="${esc(
    st.query
  )}" aria-label="Search pull requests">
    <div class="tabs" role="group" aria-label="Show">${LIST_FILTERS[
      st.listState
    ]
      .map(
        ([k, t]) =>
          `<button data-filter="${k}" aria-pressed="${
            activeFilter() === k
          }">${t}</button>`
      )
      .join("")}</div></div>`;
  if (!data) {
    html += `<div class="list">${listHead(null, repo)}</div>`;
    html +=
      entry.error && !entry.loading
        ? `<p class="note">${esc(
            errorText(entry.error, "load pull requests")
          )}</p>`
        : `<p class="note"><span class="spin"></span> Loading pull requests…</p>`;
    main.innerHTML = html;
    return;
  }
  if (entry.error && !isDenial(entry.error))
    html += `<div class="notice">${esc(
      errorText(entry.error, "refresh")
    )} Showing the last saved copy.</div>`;
  // An older server ignores the state it is asked for and answers with the open ones.
  if (st.listState === "closed" && data.state !== "closed") {
    main.innerHTML = `${html}<div class="list">${listHead(
      null,
      repo
    )}<div class="empty">The Claude app is still running an older github-prs server: quit and reopen the app. If this stays, run install.sh again.</div></div>`;
    return;
  }
  if (currentSearch()?.isUnsupported) html += OUTDATED_SEARCH_NOTICE;
  const pulls = visiblePulls(data);
  html += `<div class="list ${st.density}">${listHead(pulls, repo)}`;
  html += pulls.length
    ? pulls.map((p) => row(p, data)).join("")
    : `<div class="empty">${emptyText(data)}</div>`;
  main.innerHTML = `${html}${loadOlder(data)}</div>`;
}
const OUTDATED_SEARCH_NOTICE = `<div class="notice"><b>Quit and reopen the Claude app</b>It is still running an older version of the local <code>github-prs</code> server, which can't search: only the pull requests loaded so far are filtered. If this message stays after a restart, run <code>install.sh</code> again.</div>`;
function emptyText(data) {
  const search = supportedSearch();
  if (search?.loading) return `<span class="spin"></span> Searching on GitHub…`;
  if (search && !search.error) return "No pull request matches.";
  return `Nothing here${
    olderCursor(data) ? " among the pull requests loaded so far" : ""
  }.`;
}
// What Load more goes on from: the search, or the list.
const shownPages = (data) =>
  supportedSearch() ??
  st.older[listKey(data.repo)] ?? { endCursor: data.end_cursor };
// Missing with an older server, which answers with a single, longer page.
const olderCursor = (data) => shownPages(data).endCursor;
function loadOlder(data) {
  const { endCursor, loading, error } = shownPages(data);
  if (!st.mcp || st.hostDown || !(endCursor || error)) return "";
  const isRetry = !!error && !endCursor;
  return `<div class="older">${
    error
      ? `<span>${esc(
          errorText(error, isRetry ? "search" : "load more")
        )}</span>`
      : ""
  }<button id="load-older" ${loading ? "disabled" : ""}>${
    loading
      ? `<span class="spin"></span> Loading…`
      : isRetry
      ? "Try again"
      : "Load more"
  }</button></div>`;
}
function listHead(pulls, repo) {
  const found = supportedSearch()?.counts;
  const counts = found ? withLoadedMatches(found, pulls) : newestCounts(repo);
  const tab = (state, text) =>
    `<button data-list-state="${state}" aria-pressed="${
      st.listState === state
    }">${text}${
      counts
        ? `<span class="count-n">${counts[state].toLocaleString("en")}</span>`
        : ""
    }</button>`;
  const shown = pulls ? shownText(pulls, repo, counts) : "";
  return `<div class="list-head"><div class="states" role="group" aria-label="State">${tab(
    "open",
    "Open"
  )}${tab(
    "closed",
    "Closed"
  )}</div><span class="mut">${shown}</span>${densitySwitch()}</div>`;
}
// The loaded ones that only the page matched are not in GitHub's count.
const withLoadedMatches = (counts, pulls) => ({
  ...counts,
  [st.listState]: Math.max(counts[st.listState], pulls?.length ?? 0),
});
const newestCounts = (repo) =>
  ["open", "closed"]
    .map((state) => st.lists[listKey(repo, state)])
    .filter((entry) => entry?.data?.counts)
    .sort((left, right) => right.at - left.at)[0]?.data.counts;
function shownText(pulls, repo, counts) {
  const search = supportedSearch();
  if (search?.loading && !search.pages.length)
    return `<span class="spin"></span> Searching…`;
  if (search)
    return search.endCursor ? `first ${pulls.length}` : `${pulls.length} found`;
  if (pulls.length < loadedPulls(listKey(repo)).length)
    return `${pulls.length} shown`;
  return counts && pulls.length < counts[st.listState]
    ? `newest ${pulls.length}`
    : "";
}
function densitySwitch() {
  const button = (density, iconName, text) =>
    `<button data-density="${density}" aria-pressed="${
      st.density === density
    }" title="${text}" aria-label="${text}">${icon(iconName)}</button>`;
  return `<div class="tabs density" role="group" aria-label="Display density">${button(
    "comfortable",
    "rows",
    "Comfortable display density"
  )}${button("compact", "lines", "Compact display density")}</div>`;
}
const STATE2ROW_ICON = {
  OPEN: ["pr", "s-open", "Open"],
  MERGED: ["merged", "s-merged", "Merged"],
  CLOSED: ["prClosed", "s-closed", "Closed"],
};
function stateIcon(p) {
  const [name, tone, title] = STATE2ROW_ICON[p.state];
  return `<span class="sicon ${tone}" title="${title}">${icon(name)}</span>`;
}
function happened(p) {
  if (p.state === "MERGED")
    return `by ${esc(p.author)} was merged ${ago(p.merged_at)}`;
  if (p.state === "CLOSED")
    return `by ${esc(p.author)} was closed ${ago(p.closed_at)}`;
  return `${esc(p.author)} opened ${ago(p.created_at)}`;
}
function row(p, data) {
  const id = `${data.repo}#${p.number}`;
  const mine = p.author === data.viewer;
  const approvedByMe =
    p.reviews.some((r) => r.author === data.viewer && r.state === "APPROVED") ||
    st.approvedNow.has(id);
  let act = "";
  if (approvedByMe)
    act = `<span title="You approved" role="img" aria-label="You approved">${reviewBadge(
      "APPROVED",
      st.celebrate === id ? "pop" : ""
    )}</span>`;
  else if (!mine && st.mcp && !st.hostDown && st.listState === "open")
    act = quickApproveButton(p, id);
  const unread = isPullUnread(data.repo, p);
  return `<div class="row ${unread ? "unread-pr" : ""}">
    ${avatar(p.author)}
    <div><div class="tl">${sizeBadge(p)}${
    st.listState === "closed" ? stateIcon(p) : ""
  }${unread ? `<span class="sr">Unread:</span>` : ""}<a class="ttl" href="#pr-${
    st.repoKey
  }-${p.number}" data-open="${p.number}" title="${esc(p.title)}">${esc(
    p.title
  )}</a>${p.is_draft ? `<span class="draft">Draft</span>` : ""}${p.labels
    .map(label)
    .join("")}</div>
      ${DENSITY2META[st.density](p)}</div>
    <div class="acts">${otherReviewFaces(
      p,
      data.viewer
    )}<span class="slot">${act}</span></div>${
    st.confirmApprove === id ? approveConfirm(p) : ""
  }</div>`;
}
const DENSITY2META = { comfortable: comfortableMeta, compact: compactMeta };
const lineCounts = (p) =>
  `<span class="add">+${p.additions}</span> <span class="del">−${p.deletions}</span>`;
function comfortableMeta(p) {
  return `<div class="meta"><span>#${p.number} · ${happened(
    p
  )}</span>${stackBadge(p)}${decision(p)}${checks(p.checks)}
      <span>${lineCounts(p)} ${diffBars(p)} · ${p.changed_files} file${
    p.changed_files === 1 ? "" : "s"
  }</span>${p.comments ? `<span>💬 ${p.comments}</span>` : ""}</div>`;
}
// Every column is there even when empty, so they line up from row to row.
function compactMeta(p) {
  return `<div class="meta"><span class="who" title="${happened(p)}">#${
    p.number
  } · ${esc(p.author)}</span><span class="c-stack">${stackBadge(
    p
  )}</span><span class="c-decision">${decision(
    p
  )}</span><span class="c-checks">${checks(
    p.checks
  )}</span><span class="c-lines">${lineCounts(
    p
  )}</span><span class="c-comments">${
    p.comments ? `💬 ${p.comments}` : ""
  }</span></div>`;
}
function quickApproveButton(p, id) {
  if (st.approving.has(id))
    return `<button class="quick" disabled aria-label="Approving #${p.number}"><span class="spin"></span></button>`;
  const oneClick = ONE_CLICK_APPROVE_SIZES.includes(sizeOf(p));
  const hint = oneClick
    ? "Approve in one click, without opening"
    : `Approve without opening: asks first, as this is a ${sizeOf(p)} PR`;
  return `<button class="quick" ${
    oneClick ? "data-approve" : "data-approve-ask"
  }="${p.number}" title="${hint}" aria-label="Approve #${p.number}">${icon(
    "check"
  )}</button>`;
}
function approveConfirm(p) {
  const lines = (p.additions + p.deletions).toLocaleString();
  return `<div class="confirm" role="alertdialog" aria-label="Confirm approval"><span>Approve this ${sizeOf(
    p
  )} PR (${lines} changed lines, ${
    p.changed_files
  } files) without opening it?</span>
    <button data-approve-cancel>Cancel</button><button data-open="${
      p.number
    }">Open it</button><button class="primary" data-approve="${
    p.number
  }">Approve anyway</button></div>`;
}
function otherReviewFaces(p, viewer) {
  const others = p.reviews.filter(
    (r) =>
      r.author !== viewer && REVIEW_VERBS[r.state] && r.state !== "COMMENTED"
  );
  if (!others.length) return "";
  return `<span class="faces">${others
    .map(
      (r) =>
        `<span class="face" title="${esc(r.author)} ${
          REVIEW_VERBS[r.state]
        }">${avatar(r.author)}${reviewBadge(r.state, "mini")}</span>`
    )
    .join("")}</span>`;
}
function stackBadge(p) {
  const position = p.stack_position;
  if (!position) return "";
  const text = `${position.index}/${position.size}`;
  return `<span class="stkpos" title="Stacked PR: ${position.index} of ${
    position.size
  }, counted from the base branch">${icon("stack")}${text}</span>`;
}
