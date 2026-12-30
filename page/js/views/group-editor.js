import { GROUP_COLORS } from "../config.js";
import { fileGroups, isMainGroup } from "../file-groups.js";
import { st } from "../state.js";
import { esc } from "../util.js";
import { icon } from "./icons.js";

export function groupEditor() {
  if (!st.canEditGroups) return "";
  const { draft, error, saving } = st.groupEditor;
  const { colors, groups } = draft ?? fileGroups();
  const disabled = saving ? "disabled" : "";
  return `<div class="ge"><div class="re-head"><h2>Kinds of files</h2><span class="mut">Told apart in the file list and the diffs. The first kind that matches counts.</span></div>
    <ul class="re-list">${groups
      .map((group, index) => groupRow(group, index))
      .join("")}</ul>
    <div class="ge-foot"><label><input type="checkbox" data-group-field="colors" ${
      colors ? "checked" : ""
    }> Show the colors</label><span class="grow"></span><button class="bare" data-act="default-groups">Use the defaults</button><button data-act="add-group">Add a kind</button>${
    draft
      ? `<button data-act="cancel-groups" ${disabled}>Cancel</button><button class="primary" data-act="save-groups" ${disabled}>${
          saving ? "Saving…" : "Save"
        }</button>`
      : ""
  }</div>${
    error ? `<p class="re-error" role="alert">${esc(error)}</p>` : ""
  }</div>`;
}

function groupRow(group, index) {
  const field = (name) => `data-group-field="${name}" data-index="${index}"`;
  const id = (name) => `id="group-${name}-${index}"`;
  const options = GROUP_COLORS.map(
    (color) =>
      `<option ${color === group.color ? "selected" : ""}>${color}</option>`
  ).join("");
  const paths = isMainGroup(group)
    ? `<span class="mut ge-paths">Every other file</span>`
    : `<input class="ge-paths" ${id("paths")} ${field("paths")} value="${esc(
        group.paths.join(", ")
      )}" placeholder="tests, *.test.*, docs/api" aria-label="Folders and files" title="Names of folders or files at any depth, or paths from the root. * stands for any text." spellcheck="false">
      <label title="Its files start closed when the pull request is large and has enough other code"><input type="checkbox" ${field(
        "fold"
      )} ${
        group.fold ? "checked" : ""
      }> Fold in large PRs</label><button class="bare" data-act="remove-group" data-index="${index}" aria-label="Remove ${esc(
        group.name
      )}" title="Remove">${icon("x")}</button>`;
  return `<li style="--gc:var(--group-${esc(
    group.color
  )})"><span class="ge-swatch">${icon("folder")}</span><select ${field(
    "color"
  )} ${id(
    "color"
  )} aria-label="Color">${options}</select><input class="ge-name" ${id(
    "name"
  )} ${field("name")} value="${esc(
    group.name
  )}" placeholder="Name" aria-label="Name" maxlength="30">${paths}</li>`;
}
