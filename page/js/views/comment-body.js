import { esc } from "../util.js";
import { st } from "../state.js";
import { commentBox } from "./comment-box.js";
import { polishButton } from "./components.js";
import { icon } from "./icons.js";

export const editDraftKey = (id) => `edit:${id}`;

// `place` tells apart the copies of a comment on screen, in the timeline and in the diff: only one is edited.
export function commentBody(subject, place) {
  if (isEditing(subject.id, place)) return editorHtml(subject.id);
  return `<div data-html="${esc(subject.body_html)}" data-comment="${esc(
    subject.id
  )}" data-place="${place}"></div>`;
}
export const isEditing = (id, place) =>
  !!id && st.editing?.id === id && st.editing.place === place;

export function editorHtml(id) {
  const key = editDraftKey(id);
  const busy = st.busy.has(key);
  return `<div class="editor">${commentBox({
    key,
    text: st.texts[key] ?? "",
    attributes: `data-draft="${esc(key)}" aria-label="Edit the comment"`,
  })}<div class="ed-btns">${polishButton(
    "edit"
  )}<span class="grow"></span><button data-act="cancel-edit">Cancel</button><button class="primary" data-act="save-edit" ${
    busy ? "disabled" : ""
  }>${busy ? "Saving…" : "Save"}</button></div></div>`;
}

// An older server doesn't send the Markdown, which every action needs.
export function commentMenuButton(subject, place) {
  if (typeof subject.body !== "string") return "";
  return `<button class="bare c-more" data-act="comment-menu" data-subject="${esc(
    subject.id
  )}" data-place="${place}" aria-haspopup="menu" aria-label="More actions" title="More actions">${icon(
    "more"
  )}</button>`;
}
