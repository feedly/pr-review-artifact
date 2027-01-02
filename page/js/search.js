// Searches pull requests with GitHub's own search, which covers all of them, not only the ones loaded.
import { SEARCH_TYPING_PAUSE_MS, SERVER } from "./config.js";
import { listArguments, mergeAvatars } from "./data.js";
import { activeFilter, currentSearch, repoOf, searchKey, st } from "./state.js";
import { payloadOf } from "./util.js";
import { renderList } from "./views/pull-list.js";
import { renderTop } from "./views/top-bar.js";

const FRESH = { cache: false };

let typingPause = null;

// Called after anything that may change what is searched for; does nothing when that search is already there.
export function searchPulls() {
  clearTimeout(typingPause);
  const isTypedElsewhere = st.section === "notifications";
  if (!st.mcp || isTypedElsewhere || !searchKey()) return;
  if (currentSearch()?.isWaiting === false) return;
  const search = (st.search = newSearch());
  typingPause = setTimeout(() => {
    search.isWaiting = false;
    loadPage(search);
  }, SEARCH_TYPING_PAUSE_MS);
}

export function loadMoreFound() {
  const search = currentSearch();
  if (search.loading) return;
  search.loading = true;
  search.error = null;
  renderList();
  loadPage(search);
}

// Reads the same number of pages again, once something changed on GitHub.
export async function refreshSearch() {
  const before = currentSearch();
  if (!before || before.loading) return;
  const after = newSearch();
  try {
    do addPage(after, await fetchPage(after));
    while (after.endCursor && after.pages.length < before.pages.length);
  } catch {
    return; // The results already on screen stay.
  }
  // Another search, or a click on Load more, came meanwhile.
  if (currentSearch() !== before || before.loading) return;
  st.search = { ...after, loading: false, isWaiting: false };
  renderIfShown();
}

const newSearch = () => ({
  key: searchKey(),
  repo: repoOf(st.repoKey).repo,
  state: st.listState,
  query: [st.query.trim(), FILTER2QUALIFIERS[activeFilter()]]
    .filter(Boolean)
    .join(" "),
  pages: [],
  counts: null,
  endCursor: null,
  loading: true,
  isWaiting: true, // for the typing to stop
  error: null,
  isUnsupported: false,
});
// GitHub can't tell approvals from other reviews here, so the list leaves those out itself.
const FILTER2QUALIFIERS = {
  mine: "author:@me",
  todo: "-author:@me draft:false",
};

async function loadPage(search) {
  try {
    addPage(search, await fetchPage(search));
  } catch (e) {
    search.error = e;
  }
  search.loading = false;
  if (currentSearch() === search) renderIfShown();
}
async function fetchPage({ repo, state, query, endCursor }) {
  const args = {
    ...listArguments(repo, state),
    query,
    ...(endCursor && { after: endCursor }),
  };
  return payloadOf(
    await st.mcp.callTool(SERVER, "list_pull_requests", args, FRESH)
  );
}
function addPage(search, page) {
  // An older server ignores the query and answers with the newest pull requests.
  if (page.query === undefined) {
    search.isUnsupported = true;
    return;
  }
  mergeAvatars(page.avatars);
  search.pages = [...search.pages, page.pulls];
  search.counts = page.counts;
  search.endCursor = page.end_cursor;
}
function renderIfShown() {
  if (st.view || st.section === "notifications") return;
  renderTop();
  renderList();
}
