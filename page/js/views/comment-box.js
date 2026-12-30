// The box every comment is written in: Write and Preview, the formatting buttons, and the images (js/image-upload.js).
import { esc } from "../util.js";
import { currentDetail, st } from "../state.js";
import { rowsOf } from "../expansion.js";
import { rowRange } from "../patch.js";
import { renderMarkdown } from "../actions.js";
import { mountAll } from "./components.js";
import { icon } from "./icons.js";

export const COMPOSER_DRAFT = "inline";
export const REVIEW_BOX = "review";

// How each toolbar button changes the selected text: around it, or at the start of each of its lines.
const FORMAT2EDIT = {
  heading: { title: "Heading", icon: "heading", linePrefix: () => "### " },
  bold: { title: "Bold", icon: "bold", around: ["**", "**"] },
  italic: { title: "Italic", icon: "italic", around: ["_", "_"] },
  quote: { title: "Quote", icon: "quote", linePrefix: () => "> " },
  code: { title: "Code", icon: "code", around: ["`", "`"] },
  link: { title: "Link", icon: "link", around: ["[", "](url)"] },
  ul: { title: "Bulleted list", icon: "ul", linePrefix: () => "- " },
  ol: { title: "Numbered list", icon: "ol", linePrefix: (k) => `${k + 1}. ` },
  tasks: { title: "Task list", icon: "tasks", linePrefix: () => "- [ ] " },
};

// `attributes` are the textarea's own. The text stays in the page during a preview, only hidden.
export function commentBox({ key, text, attributes, suggestFor }) {
  const preview = shownPreview(key, text);
  const suggestion =
    suggestFor && suggestionOf(suggestFor)
      ? toolButton("suggestion", "Suggest a change to these lines", "fileMod")
      : "";
  return `<div class="cp-box${preview ? " previewing" : ""}" data-box="${esc(
    key
  )}"><div class="cp-bar"><div class="cp-tabs" role="tablist"><button role="tab" data-act="box-write" aria-selected="${!preview}">Write</button><button role="tab" data-act="box-preview" aria-selected="${!!preview}">Preview</button></div><div class="cp-tools">${suggestion}${Object.entries(
    FORMAT2EDIT
  )
    .map(([name, edit]) => toolButton(name, edit.title, edit.icon))
    .join(
      ""
    )}<button class="bare" data-act="pick-image" title="Add images, or paste or drop them in the box" aria-label="Add images">${icon(
    "image"
  )}</button></div></div><textarea ${attributes}>${esc(
    text
  )}</textarea><div class="cp-preview">${
    preview ? previewHtml(preview) : ""
  }</div></div>`;
}
const toolButton = (name, title, iconName) =>
  `<button class="bare" data-act="format" data-format="${name}" title="${title}" aria-label="${title}">${icon(
    iconName
  )}</button>`;

export const textareaOf = (el) =>
  el.closest(".cp-box").querySelector("textarea");
export const findBox = (key) =>
  document.querySelector(`.cp-box[data-box="${CSS.escape(key)}"]`);

// A preview of another text is an old one: the draft was sent or changed since.
function shownPreview(key, text) {
  const preview = st.previews.get(key);
  return preview?.text === text.trim() ? preview : null;
}
const previewHtml = ({ html }) =>
  html == null
    ? `<span class="spin"></span>`
    : `<div data-html="${esc(html)}"></div>`;

export async function showPreview(el) {
  const box = el.closest(".cp-box");
  const key = box.dataset.box;
  const text = textareaOf(box).value.trim();
  setPreviewing(box, true);
  if (!text) {
    box.querySelector(
      ".cp-preview"
    ).innerHTML = `<span class="mut">Nothing to preview</span>`;
    return;
  }
  const preview = { text, html: null };
  st.previews.set(key, preview);
  drawPreview(box, preview);
  preview.html = await renderMarkdown(currentDetail().repo, text).catch(
    () => "<p>Couldn't render the preview.</p>"
  );
  // The box may have been drawn again, or be back to writing.
  const shown = st.previews.get(key) === preview && findBox(key);
  if (shown) drawPreview(shown, preview);
}
function drawPreview(box, preview) {
  box.querySelector(".cp-preview").innerHTML = previewHtml(preview);
  mountAll(box);
}
export function showWriting(el) {
  const box = el.closest(".cp-box");
  st.previews.delete(box.dataset.box);
  setPreviewing(box, false);
  textareaOf(box).focus({ preventScroll: true });
}
function setPreviewing(box, isPreviewing) {
  box.classList.toggle("previewing", isPreviewing);
  for (const tab of box.querySelectorAll("[role=tab]"))
    tab.setAttribute(
      "aria-selected",
      (tab.dataset.act === "box-preview") === isPreviewing
    );
}

export function formatSelection(button) {
  const box = textareaOf(button);
  box.focus();
  const { selectionStart: start, selectionEnd: end, value } = box;
  if (button.dataset.format === "suggestion") {
    const newLine = start && value[start - 1] !== "\n" ? "\n" : "";
    box.setSelectionRange(start, start);
    insertText(`${newLine}${suggestionOf(targetOf(button))}\n`);
    return;
  }
  const { around, linePrefix } = FORMAT2EDIT[button.dataset.format];
  if (around) {
    insertText(around[0] + value.slice(start, end) + around[1]);
    box.setSelectionRange(start + around[0].length, end + around[0].length);
    return;
  }
  const lineStart = value.lastIndexOf("\n", start - 1) + 1;
  const lines = value.slice(lineStart, end).split("\n");
  box.setSelectionRange(lineStart, end);
  insertText(lines.map((line, k) => linePrefix(k) + line).join("\n"));
}
// In the box that has the focus. execCommand rather than setRangeText, so that undo works; it also fires the input
// event that saves the draft.
export const insertText = (text) =>
  document.execCommand("insertText", false, text);

// The lines a box is about: those of its thread, or those picked for a new comment.
function targetOf(el) {
  const id = el.closest("[data-thread]")?.dataset.thread;
  return id ? currentDetail().threads.find((t) => t.id === id) : st.composer;
}
// GitHub only takes suggestions on lines of the new version, still in the diff.
function suggestionOf(target) {
  const f =
    target.line &&
    !target.outdated &&
    currentDetail()?.files.find((file) => file.path === target.path);
  const range = f?.patch && rowRange(rowsOf(f), target);
  if (!range) return null;
  const rows = rowsOf(f).slice(range.first, range.last + 1);
  if (rows.some((row) => row.t === "r")) return null;
  return `\`\`\`suggestion\n${rows.map((row) => row.text).join("\n")}\n\`\`\``;
}
