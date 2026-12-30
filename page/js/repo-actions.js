// Choosing the repositories to follow. The server keeps them, in a file on this computer.
import { REPO_SUGGESTIONS_CACHE, SERVER } from "./config.js";
import { errorText } from "./actions.js";
import { applyRepos } from "./data.js";
import { REPOS, st } from "./state.js";
import { payloadOf } from "./util.js";
import { renderRepoEditor } from "./views/repo-editor.js";

export const REPO_ACTIONS = {
  "toggle-repo-editor": toggleRepoEditor,
  "add-typed-repo": addTypedRepo,
  "add-repo": (el) => saveRepos([...followed(), el.dataset.name]),
  "remove-repo": (el) =>
    saveRepos(followed().filter((repo) => repo !== el.dataset.name)),
  "move-repo-up": (el) => saveRepos(movedUp(followed(), el.dataset.name)),
  "retry-repo-suggestions": loadRepoSuggestions,
};
const followed = () => REPOS.map((r) => r.repo);

export function toggleRepoEditor() {
  st.repoEditor.open = !st.repoEditor.open;
  st.repoEditor.error = null;
  renderRepoEditor();
  if (st.repoEditor.open) loadRepoSuggestions();
}

export function addTypedRepo() {
  const typed = st.repoEditor.typed.trim();
  if (typed) saveRepos([...followed(), typed]);
}

function movedUp(repos, repo) {
  const index = repos.indexOf(repo);
  return repos.with(index - 1, repo).with(index, repos[index - 1]);
}

async function saveRepos(repos) {
  const editor = st.repoEditor;
  if (editor.saving || !st.mcp) return;
  editor.saving = true;
  editor.error = null;
  renderRepoEditor();
  try {
    const saved = payloadOf(
      await st.mcp.callTool(SERVER, "set_repos", { repos })
    );
    editor.typed = "";
    applyRepos(saved.repos);
    st.mcp.invalidate(SERVER, "list_repos", null).catch(() => {});
    st.mcp.invalidate(SERVER, "list_notifications", {}).catch(() => {});
  } catch (e) {
    editor.error = errorText(e, "save your repositories");
  }
  editor.saving = false;
  renderRepoEditor();
}

export async function loadRepoSuggestions() {
  const editor = st.repoEditor;
  if (editor.suggestions || editor.loading || !st.mcp || !st.canEditRepos)
    return;
  editor.loading = true;
  editor.suggestionsFailed = false;
  renderRepoEditor();
  try {
    editor.suggestions = payloadOf(
      await st.mcp.callTool(
        SERVER,
        "suggest_repos",
        {},
        { cache: REPO_SUGGESTIONS_CACHE }
      )
    ).repos;
  } catch {
    editor.suggestionsFailed = true;
  }
  editor.loading = false;
  renderRepoEditor();
}
