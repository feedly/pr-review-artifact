import { CACHE, SERVER } from "./config.js";
import { st } from "./state.js";
import { readHash } from "./router.js";
import {
  checkClipboard,
  followOpenedLinks,
  onRepos,
  watchCurrent,
} from "./data.js";
import { followChanges } from "./live.js";
import { loadRepoSuggestions } from "./repo-actions.js";
import { isRepoEditorOpen } from "./views/repo-editor.js";
import { showColumnWidths } from "./views/column-width.js";
import { render } from "./views/render.js";
import { listenToPageEvents } from "./events.js";

async function startPage() {
  showColumnWidths();
  listenToPageEvents();
  readHash();
  try {
    st.mcp = (await window.claude?.use?.("mcp")) || null;
  } catch {
    st.mcp = null;
  }
  st.mcp?.watchTool(
    SERVER,
    "list_repos",
    null,
    (ev) => {
      onRepos(ev);
      // The hash was read before this repository was known.
      if (!st.view && location.hash.startsWith("#pr-")) readHash();
      if (isRepoEditorOpen()) loadRepoSuggestions();
      if (st.reposLoaded) followOpenedLinks();
    },
    { cache: CACHE }
  );
  watchCurrent();
  followChanges();
  checkClipboard();
  render();
}

startPage();
