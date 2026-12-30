import { $, esc } from "./util.js";
import { currentDetail, st } from "./state.js";
import { rowsOf } from "./expansion.js";
import {
  clampToHunk,
  clampToPatch,
  rangeText,
  rowRange,
  snippetOf,
  targetOfRows,
} from "./patch.js";
import { rerenderPath } from "./views/diff.js";
import {
  readCommentHighlight,
  rememberPressedComment,
} from "./comment-highlight.js";
import { focusComposer, revealComposer } from "./views/composer.js";
import { icon } from "./views/icons.js";

const SIGN_LENGTH = 1; // the +, - or space before each line of code
let drag = null; // {index, from, to}: the file and rows the pointer is going over
let highlighted = null; // what the floating menu is about: {target, canComment, text, range} for code, {body, markdown, range} for a comment

export function openComposer(target) {
  const before = st.composer;
  st.composer = target;
  if (before && before.path !== target.path) rerenderPath(before.path);
  rerenderPath(target.path);
  focusComposer();
  revealComposer();
}
export function closeComposer() {
  const { path } = st.composer;
  st.composer = null;
  rerenderPath(path);
}
export function openComposerAtRow(index, row) {
  const f = currentDetail().files[index];
  openComposer(targetOfRows(f.path, rowsOf(f), row, row));
}

export function listenToLineSelection() {
  document.addEventListener("pointerdown", startDrag);
  // Pressing a button of the menu would clear the highlight, and the menu with it, before the click.
  $("hl-menu").addEventListener("mousedown", (e) => e.preventDefault());
  document.addEventListener("pointermove", moveDrag);
  document.addEventListener("pointerup", endDrag);
  document.addEventListener("pointercancel", cancelDrag);
  document.addEventListener("selectionchange", () => {
    if (highlighted?.target && window.getSelection().isCollapsed)
      hideHighlightMenu();
  });
  addEventListener("scroll", () => highlighted && placeHighlightMenu(), {
    passive: true,
  });
}

function startDrag(e) {
  if (!e.target.closest?.("#hl-menu")) hideHighlightMenu();
  rememberPressedComment(e.target);
  keepSelectionInHalf(e.target);
  const plus = e.target.closest?.(".plus");
  if (!plus || e.button !== 0 || e.pointerType === "touch") return;
  e.preventDefault();
  const [index, row] = plus.dataset.line.split(":").map(Number);
  drag = { index, from: row, to: row };
  document.body.classList.add("dragging");
  paintDrag();
}
// In the split view, highlighting one version's code must not take in the other's, on the same table rows.
function keepSelectionInHalf(target) {
  const half = target.closest?.("[data-half]")?.dataset.half;
  if (half) document.body.dataset.selecting = half;
}
function moveDrag(e) {
  if (!drag) return;
  const over = document
    .elementFromPoint(e.clientX, e.clientY)
    ?.closest(`#file-${drag.index} [data-row]`);
  if (!over) return;
  const rows = rowsOf(currentDetail().files[drag.index]);
  drag.to = clampToPatch(rows, drag.from, +over.dataset.row);
  paintDrag();
}
function endDrag(e) {
  if (!drag) {
    // The browser updates the selection after this event.
    setTimeout(showHighlightMenu, 0, e);
    return;
  }
  const { index, from, to } = drag;
  stopDrag();
  const f = currentDetail().files[index];
  openComposer(targetOfRows(f.path, rowsOf(f), from, to));
}
// Clears the painted rows, which a drag that ends without a comment box would leave behind.
function cancelDrag() {
  if (!drag) return;
  const { index } = drag;
  stopDrag();
  rerenderPath(currentDetail().files[index].path);
}
function stopDrag() {
  drag = null;
  document.body.classList.remove("dragging");
}
function paintDrag() {
  const [first, last] = [
    Math.min(drag.from, drag.to),
    Math.max(drag.from, drag.to),
  ];
  for (const el of document.querySelectorAll(`#file-${drag.index} [data-row]`))
    el.classList.toggle(
      "sel",
      +el.dataset.row >= first && +el.dataset.row <= last
    );
}

// Highlighting code in a diff, or text in a comment, offers what to do with it, just by the highlight.
function showHighlightMenu(e) {
  if (e.target.closest?.("#hl-menu")) return;
  highlighted = st.view ? readHighlight() ?? readCommentHighlight() : null;
  if (!highlighted) return hideHighlightMenu();
  highlighted.x = e.clientX;
  const { top, bottom } = highlighted.range.getBoundingClientRect();
  highlighted.isBelow = e.clientY > (top + bottom) / 2;
  $("hl-menu").innerHTML = highlighted.target
    ? codeButtons(highlighted)
    : TEXT_BUTTONS;
  placeHighlightMenu();
}
const codeButtons = ({ target, canComment }) =>
  `<button data-act="ask-about-highlight" title="Open Claude Code with this code as context">Ask Claude Code ↗</button>${
    canComment
      ? `<button data-act="comment-highlight" title="Comment on ${esc(
          rangeText(target)
        )}">${icon("comment")}Comment</button>`
      : ""
  }`;
const TEXT_BUTTONS = `<button data-act="ask-about-text" title="Open Claude Code with this text as context">Ask Claude Code ↗</button><button data-act="quote-highlight" title="Quote it in your reply">${icon(
  "quote"
)}Quote reply</button>`;

const MENU_GAP = 8;
// Follows the highlight as the page scrolls, and hides with it.
function placeHighlightMenu() {
  const { x, isBelow, range } = highlighted;
  const { top, bottom, width } = range.getBoundingClientRect();
  const edge = isBelow ? bottom : top;
  const menu = $("hl-menu");
  menu.hidden = !width || edge < 0 || edge > innerHeight;
  if (menu.hidden) return;
  const { offsetWidth, offsetHeight } = menu;
  const above = edge - offsetHeight - MENU_GAP;
  const below = edge + MENU_GAP;
  const showBelow = isBelow
    ? below + offsetHeight < innerHeight - MENU_GAP
    : above < MENU_GAP;
  const left = Math.max(
    MENU_GAP,
    Math.min(x - offsetWidth / 2, innerWidth - offsetWidth - MENU_GAP)
  );
  menu.classList.toggle("below", showBelow);
  menu.style.left = `${left}px`;
  menu.style.top = `${showBelow ? below : above}px`;
  menu.style.setProperty("--arrow", `${x - left}px`);
}
export function hideHighlightMenu() {
  $("hl-menu").hidden = true;
  highlighted = null;
}
export const takeHighlight = () => {
  const taken = highlighted;
  hideHighlightMenu();
  return taken;
};

function readHighlight() {
  const selection = window.getSelection();
  const text = selection.toString();
  if (selection.isCollapsed || !text.trim()) return null;
  const range = selection.getRangeAt(0);
  const start = rowOf(range.startContainer);
  const file = start?.closest(".file");
  if (!file || file !== fileOf(range.endContainer)) return null;
  const f = currentDetail().files[+file.id.slice(5)];
  const rows = rowsOf(f);
  const from = +start.dataset.row;
  const to = clampToHunk(
    rows,
    from,
    lastRowIn(range, file, start.dataset.half) ?? from
  );
  return {
    target: targetOfRows(f.path, rows, from, to),
    canComment: !rows.slice(from, to + 1).some((row) => row.revealed),
    text,
    range,
  };
}
// The last row with some of its code in the range: dragging down to the start of a line selects none of it.
function lastRowIn(range, file, half) {
  const cells = file.querySelectorAll(
    half ? `td.c[data-half="${half}"]` : "tr[data-row] > td.c"
  );
  const last = [...cells].findLast((cell) => {
    if (!range.intersectsNode(cell)) return false;
    if (!cell.contains(range.endContainer)) return true;
    const selected = document.createRange();
    selected.setStart(cell, 0);
    selected.setEnd(range.endContainer, range.endOffset);
    return selected.toString().length > SIGN_LENGTH;
  });
  return last && +last.closest("[data-row]").dataset.row;
}
const elementOf = (node) =>
  node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
const fileOf = (node) => elementOf(node)?.closest("#files .file");
const rowOf = (node) => elementOf(node)?.closest("#files [data-row]");

// What Ask Claude Code is told about some lines. Part of a single line is quoted too, as the snippet shows it whole.
export function codeContext(target, question, text = "") {
  const f = currentDetail().files.find((file) => file.path === target.path);
  const rows = f.patch ? rowsOf(f) : [];
  const range = rowRange(rows, target);
  const isPart =
    text &&
    range?.first === range?.last &&
    text.trim() !== rows[range.first].text.trim();
  return {
    path: target.path,
    range: rangeText(target),
    snippet: snippetOf(rows, target),
    question: (isPart ? `I highlighted \`${text.trim()}\`. ` : "") + question,
  };
}
