// Editing the kinds of files. The server keeps them, in the same file as the repositories.
import { DEFAULT_FILE_GROUPS, SERVER } from "./config.js";
import { errorText } from "./actions.js";
import { fileGroups, isMainGroup } from "./file-groups.js";
import { st } from "./state.js";
import { payloadOf, store } from "./util.js";
import { render } from "./views/render.js";
import { renderRepoEditor } from "./views/repo-editor.js";

export const GROUP_ACTIONS = {
  "add-group": () =>
    changeDraft((draft) =>
      draft.groups.push({ name: "", color: "purple", fold: false, paths: [""] })
    ),
  "remove-group": (el) =>
    changeDraft((draft) => draft.groups.splice(+el.dataset.index, 1)),
  "default-groups": () => {
    st.groupEditor.draft = structuredClone(DEFAULT_FILE_GROUPS);
    renderRepoEditor();
  },
  "cancel-groups": () => {
    st.groupEditor = { draft: null, error: null, saving: false };
    renderRepoEditor();
  },
  "save-groups": saveGroups,
};

// Nothing is saved until Save, which only shows once something changed.
export function editGroupField(input) {
  const { groupField, index } = input.dataset;
  const value = input.type === "checkbox" ? input.checked : input.value;
  const isFirst = !st.groupEditor.draft;
  const draft = ensureDraft();
  if (groupField === "colors") draft.colors = value;
  else
    draft.groups[index][groupField] =
      groupField === "paths" ? value.split(",") : value;
  if (isFirst || groupField === "color") renderRepoEditor();
}

export function applyFileGroups(groups) {
  if (JSON.stringify(groups) === JSON.stringify(st.fileGroups)) return;
  st.fileGroups = groups;
  store.set("file-groups", groups);
}

const ensureDraft = () =>
  (st.groupEditor.draft ??= structuredClone(fileGroups()));
function changeDraft(change) {
  change(ensureDraft());
  renderRepoEditor();
}

async function saveGroups() {
  const editor = st.groupEditor;
  editor.saving = true;
  editor.error = null;
  renderRepoEditor();
  try {
    const { file_groups } = payloadOf(
      await st.mcp.callTool(SERVER, "set_repos", {
        file_groups: withoutSpaces(editor.draft),
      })
    );
    editor.draft = null;
    applyFileGroups(file_groups);
    st.mcp.invalidate(SERVER, "list_repos", null).catch(() => {});
  } catch (e) {
    editor.error = errorText(e, "save the kinds of files");
  }
  editor.saving = false;
  render();
}
const withoutSpaces = ({ colors, groups }) => ({
  colors,
  groups: groups.map((group) =>
    isMainGroup(group)
      ? group
      : {
          ...group,
          paths: group.paths.map((path) => path.trim()).filter(Boolean),
        }
  ),
});
