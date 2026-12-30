import { $, esc, keepingFocus } from "../util.js";
import { REPOS, st } from "../state.js";
import { repoColor } from "./components.js";
import { groupEditor } from "./group-editor.js";
import { icon } from "./icons.js";

const NEEDS_NEWER_SERVER = `<div class="notice"><b>Quit and reopen the Claude app</b>It is still running an older version of the local <code>github-prs</code> server, which can't change the repositories. If this message stays after a restart, run <code>install.sh</code> again.</div>`;

export const isRepoEditorOpen = () =>
  st.repoEditor.open || (!REPOS.length && st.reposLoaded);

export const renderRepoEditor = () => keepingFocus(renderRepoEditorNow);
function renderRepoEditorNow() {
  const open = isRepoEditorOpen();
  $("repo-editor-toggle").setAttribute("aria-expanded", String(open));
  const panel = $("repo-editor");
  panel.hidden = !open;
  panel.innerHTML = open ? editorHtml() : "";
}

function editorHtml() {
  const close = REPOS.length
    ? `<button class="bare" data-act="toggle-repo-editor" aria-label="Close" title="Close">${icon(
        "x"
      )}</button>`
    : "";
  const head = `<div class="re-head"><h2>${
    REPOS.length ? "Your repositories" : "Choose your repositories"
  }</h2><span class="mut">Each one is a tab, in this order. Saved on this computer only.</span>${close}</div>`;
  if (!st.canEditRepos)
    return `<div class="re-in">${head}${NEEDS_NEWER_SERVER}</div>`;
  return `<div class="re-in">${head}<div class="re-cols"><div>${followedHtml()}${addHtml()}</div><div>${suggestionsHtml()}</div></div>${groupEditor()}</div>`;
}

const disabled = () => (st.repoEditor.saving ? "disabled" : "");

function followedHtml() {
  return `<ul class="re-list">${REPOS.map(
    ({ repo }, index) =>
      `<li style="--rc:${repoColor(
        repo
      )}"><span class="rdot"></span><span class="re-name">${esc(repo)}</span>${
        index
          ? `<button class="bare" data-act="move-repo-up" data-name="${esc(
              repo
            )}" aria-label="Move ${esc(
              repo
            )} up" title="Move up" ${disabled()}>↑</button>`
          : ""
      }<button class="bare" data-act="remove-repo" data-name="${esc(
        repo
      )}" aria-label="Stop following ${esc(
        repo
      )}" title="Stop following" ${disabled()}>${icon("x")}</button></li>`
  ).join("")}</ul>`;
}

function addHtml() {
  const { typed, error, saving } = st.repoEditor;
  return `<div class="re-add"><input id="repo-typed" value="${esc(
    typed
  )}" placeholder="owner/name, or its GitHub link" aria-label="Repository to follow" autocomplete="off" spellcheck="false"><button data-act="add-typed-repo" ${disabled()}>${
    saving ? `<span class="spin"></span>` : "Add"
  }</button></div>${
    error ? `<p class="re-error" role="alert">${esc(error)}</p>` : ""
  }`;
}

function suggestionsHtml() {
  const { suggestions, suggestionsFailed } = st.repoEditor;
  const title = `<h3>Where you contribute the most</h3>`;
  if (suggestionsFailed)
    return `${title}<p class="mut">GitHub didn't answer. <button class="bare" data-act="retry-repo-suggestions">Try again</button></p>`;
  if (!suggestions)
    return `${title}<p class="mut"><span class="spin"></span> Looking at your last 12 months…</p>`;
  const left = suggestions.filter(
    ({ repo }) => !REPOS.some((r) => r.repo === repo)
  );
  if (!left.length)
    return `${title}<p class="mut">Nothing else to suggest.</p>`;
  return `${title}<ul class="re-list">${left
    .map(
      (suggestion) =>
        `<li><span class="re-name">${esc(
          suggestion.repo
        )}</span><span class="mut">${contributionsText(
          suggestion
        )}</span><button data-act="add-repo" data-name="${esc(
          suggestion.repo
        )}" aria-label="Follow ${esc(
          suggestion.repo
        )}" ${disabled()}>Add</button></li>`
    )
    .join("")}</ul>`;
}
const contributionsText = ({ merged_pulls, commits }) =>
  merged_pulls
    ? `${merged_pulls} merged PR${merged_pulls === 1 ? "" : "s"}`
    : `${commits} commit${commits === 1 ? "" : "s"}`;
