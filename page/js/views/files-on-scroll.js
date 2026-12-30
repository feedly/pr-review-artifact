import { $ } from "../util.js";
import { currentDetail, isFileOpen, st } from "../state.js";
import { fileBlock, rerenderFile } from "./diff.js";
import { mountAll } from "./components.js";

const DRAW_AHEAD_PX = 1500;
const LINE_HEIGHT_PX = 20;

let observer = null;

// Drawing every diff of a large PR at once is slow: an open file is an empty box of about its height until
// it comes near the screen.
export const filesHtml = (d) =>
  d.files
    .map((f, i) => {
      const open = isFileOpen(d, f);
      return fileBlock(f, i, d, open, open && f.patch ? heightOf(f) : null);
    })
    .join("");

const heightOf = (f) =>
  st.fileHeights.get(f.path) ?? f.patch.split("\n").length * LINE_HEIGHT_PX;

// To call before replacing the files, so that their boxes take the same room and the page doesn't jump.
export function rememberFileHeights() {
  for (const el of document.querySelectorAll(".file:not(.closed, .undrawn)"))
    st.fileHeights.set(
      el.dataset.path,
      el.querySelector(".diff").getBoundingClientRect().height
    );
}

export function drawFilesOnScroll() {
  observer?.disconnect();
  drawFilesNearScreen();
  observer = new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries)
        if (isIntersecting && target.isConnected) drawFile(target);
    },
    { rootMargin: `${DRAW_AHEAD_PX}px 0px` }
  );
  for (const el of document.querySelectorAll(".undrawn")) observer.observe(el);
}

export function rerenderFiles() {
  rememberFileHeights();
  $("files").innerHTML = filesHtml(currentDetail());
  mountAll($("files"));
  drawFilesOnScroll();
}

// Right after a render, without waiting for the observer, which would show the empty boxes for a moment.
function drawFilesNearScreen() {
  const composerPath = st.composer?.path;
  for (const el of document.querySelectorAll(".undrawn")) {
    const { top, bottom } = el.getBoundingClientRect();
    const isNear = bottom > -DRAW_AHEAD_PX && top < innerHeight + DRAW_AHEAD_PX;
    if (isNear || el.dataset.path === composerPath) drawFile(el);
  }
}

const drawFile = (el) => rerenderFile(+el.id.slice(5));
