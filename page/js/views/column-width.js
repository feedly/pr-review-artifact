// The file list and the comments panel, resized by dragging the line beside them.
import { $, store } from "../util.js";
import { keepingPlace } from "./diff.js";

const KEY_STEP = 20;
// The limits are in the CSS, which knows the window's width.
const COLUMNS = {
  tree: { variable: "--tree-width", label: "Width of the file list", side: 1 },
  comments: {
    variable: "--comments-width",
    label: "Width of the comments",
    side: -1,
  },
};
const storeKey = (name) => `${name}-width`;

export const columnHandle = (name) =>
  `<div class="col-handle" data-resize="${name}" role="separator" aria-orientation="vertical" tabindex="0" aria-label="${COLUMNS[name].label}" title="Drag to resize, double-click to reset"></div>`;

export function showColumnWidths() {
  for (const name of Object.keys(COLUMNS)) {
    const width = store.get(storeKey(name), null);
    if (width) setVariable(name, width);
  }
}

export function listenToColumnResizing() {
  document.addEventListener("pointerdown", (e) => {
    const handle = handleOf(e);
    if (handle && e.button === 0) startDragging(e, handle);
  });
  document.addEventListener("dblclick", (e) => {
    const name = handleOf(e)?.dataset.resize;
    if (name) resetWidth(name);
  });
  document.addEventListener("keydown", (e) => {
    const name = handleOf(e)?.dataset.resize;
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!name || !direction) return;
    e.preventDefault();
    setWidth(name, widthOf(name) + direction * COLUMNS[name].side * KEY_STEP);
    saveWidth(name);
  });
}

const handleOf = (e) => e.target.closest?.("[data-resize]");
const widthOf = (name) => $(name).getBoundingClientRect().width;
const setVariable = (name, width) =>
  document.documentElement.style.setProperty(
    COLUMNS[name].variable,
    `${width}px`
  );
const setWidth = (name, width) =>
  keepingPlace(() => setVariable(name, Math.max(0, Math.round(width))));
// As shown, so a drag past the limit leaves nothing to drag back.
function saveWidth(name) {
  const width = Math.round(widthOf(name));
  setVariable(name, width);
  store.set(storeKey(name), width);
}
function resetWidth(name) {
  store.del(storeKey(name));
  keepingPlace(() =>
    document.documentElement.style.removeProperty(COLUMNS[name].variable)
  );
}

// Listens on the document: a refresh may redraw the handle during the drag.
function startDragging(start, handle) {
  start.preventDefault();
  handle.setPointerCapture(start.pointerId);
  const name = handle.dataset.resize;
  const startWidth = widthOf(name);
  let x = start.clientX;
  let frame = null;
  const resize = () => {
    frame = null;
    if ($(name))
      setWidth(name, startWidth + (x - start.clientX) * COLUMNS[name].side);
  };
  const move = (e) => {
    x = e.clientX;
    frame ??= requestAnimationFrame(resize);
  };
  const stop = () => {
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerup", stop);
    document.removeEventListener("pointercancel", stop);
    document.body.classList.remove("resizing");
    if (frame) {
      cancelAnimationFrame(frame);
      resize();
    }
    if (x !== start.clientX && $(name)) saveWidth(name);
  };
  document.body.classList.add("resizing");
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", stop);
  document.addEventListener("pointercancel", stop);
}
