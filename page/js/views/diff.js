import { $, esc, keepingFocus, safeUrl, store } from "../util.js";
import {
  currentDetail,
  isFileOpen,
  isViewed,
  setFilesOpen,
  st,
} from "../state.js";
import { diffBars, mountAll } from "./components.js";
import { composerHtml } from "./composer.js";
import { diffTable } from "./diff-table.js";
import { icon } from "./icons.js";
import { pendingHtml, threadHtml } from "./threads.js";
import { groupOf, groupStyle, isMainGroup } from "../file-groups.js";
import { markJump, renderKinds, renderTree } from "./file-tree.js";
import { rerenderFiles } from "./files-on-scroll.js";

const FILE_HEADER_HEIGHT = 44;

// With `undrawnHeight`, the diff is an empty box of that height, drawn later.
export function fileBlock(f, i, d, open, undrawnHeight = null) {
  const undrawn = undrawnHeight !== null;
  const group = groupOf(f);
  const aside = !isMainGroup(group);
  const head = `<div class="fh" data-file="${i}" role="button" tabindex="0" aria-expanded="${open}" style="${groupStyle(
    group
  )}"><span class="chev">${
    open ? "▾" : "▸"
  }</span><span class="path" title="${esc(f.path)}"><span dir="ltr">${
    f.previous_path ? esc(f.previous_path) + " → " : ""
  }${esc(f.path)}</span></span>${
    aside ? `<span class="f-kind">${esc(group.name)}</span>` : ""
  }<span class="fstat"><span class="add">+${
    f.additions
  }</span> <span class="del">−${f.deletions}</span> ${diffBars(
    f
  )}</span>${fileButtons(f, d)}</div>`;
  return `<div class="file ${aside ? "aside" : ""} ${open ? "" : "closed"} ${
    undrawn ? "undrawn" : ""
  }" id="file-${i}" data-path="${esc(f.path)}">${head}<div class="diff" ${
    undrawn ? `style="height:${undrawnHeight}px"` : ""
  }>${
    open && !undrawn ? fileComments(f, d) + fileBody(f, i, d) : ""
  }</div></div>`;
}
function fileButtons(f, d) {
  if (!d.id) return "";
  const viewed = isViewed(d, f);
  const changed = !viewed && f.viewed_state === "DISMISSED";
  return `<button class="viewed" data-act="toggle-viewed" aria-pressed="${viewed}" title="${
    changed
      ? "Changed since you viewed it"
      : "Saved on GitHub: a viewed file collapses"
  }"><span class="vbox">${viewed ? icon("check") : ""}</span>Viewed${
    changed ? `<span class="vdot"></span>` : ""
  }</button><button class="bare" data-act="view-in-claude" aria-label="View file in Claude" title="View file in Claude: opens your session on this pull request, with its changes at this file">${icon(
    "claude"
  )}</button><button class="bare fcomment" data-act="comment-file" aria-label="Comment on this file" title="Comment on this file">${icon(
    "comment"
  )}</button>`;
}
// What people said about the whole file, above its diff.
function fileComments(f, d) {
  const threads = d.threads.filter((t) => t.on_file && t.path === f.path);
  const pending = st.pending.filter((p) => !p.line && p.path === f.path);
  const composer = st.composer;
  const composing = composer && !composer.line && composer.path === f.path;
  if (!threads.length && !pending.length && !composing) return "";
  return `<div class="fcomments">${threads
    .map((t) => threadHtml(t, "diff"))
    .join("")}${pending.map(pendingHtml).join("")}${
    composing ? composerHtml(d) : ""
  }</div>`;
}
function fileBody(f, i, d) {
  if (f.patch) return diffTable(f, i, d);
  const why = f.patch_omitted
    ? "Diff too large to show here."
    : f.status === "renamed"
    ? "File renamed without changes."
    : "Binary file or no diff.";
  return `<div class="omit">${why} <a href="${esc(
    safeUrl(`${d.url}/files`)
  )}">See it on GitHub ↗</a></div>`;
}
export function rerenderFile(i) {
  const d = currentDetail(),
    el = $("file-" + i);
  if (!d || !el) return;
  const open = !el.classList.contains("closed");
  keepingFocus(() => {
    el.outerHTML = fileBlock(d.files[i], i, d, open);
    mountAll($("file-" + i));
  });
}
export const rerenderPath = (path) =>
  rerenderFile(currentDetail().files.findIndex((f) => f.path === path));
export function setFileOpen(i, open) {
  const d = currentDetail();
  setFilesOpen(d, [d.files[i]], open);
  $("file-" + i).classList.toggle("closed", !open);
  rerenderFile(i);
  renderOpenState(d);
}
export function toggleFile(i) {
  setFileOpen(i, $("file-" + i).classList.contains("closed"));
}
export function toggleAll() {
  const d = currentDetail();
  const open = !document.querySelector(".file:not(.closed)");
  setFilesOpen(d, d.files, open);
  rerenderFiles();
  renderOpenState(d);
}
export function toggleKind(name) {
  const d = currentDetail();
  const files = d.files.filter((f) => groupOf(f).name === name);
  setFilesOpen(d, files, !files.some((f) => isFileOpen(d, f)));
  keepingPlace(rerenderFiles);
  renderOpenState(d);
}
function renderOpenState(d) {
  $("toggle-all").textContent = toggleAllText(d);
  renderKinds(d);
  renderTree(d);
}
export const toggleAllText = (d) =>
  d.files.some((f) => isFileOpen(d, f)) ? "Collapse all" : "Expand all";
export function setDiffView(view) {
  st.diffView = view;
  store.set("diff-view", view);
  keepingPlace(() => {
    $("diff-view").outerHTML = diffViewSwitch();
    rerenderFiles();
  });
}
export function diffViewSwitch() {
  const button = (view, text) =>
    `<button data-act="diff-view" data-view="${view}" aria-pressed="${
      st.diffView === view
    }">${text}</button>`;
  return `<span class="dview" id="diff-view" role="group" aria-label="Diff layout">${button(
    "unified",
    "Unified"
  )}${button("split", "Split")}</span>`;
}
// Lines wrap differently in another layout or width: keeps the first line in view where it was.
export function keepingPlace(render) {
  const top =
    $("files-head").getBoundingClientRect().bottom + FILE_HEADER_HEIGHT;
  const anchor = [
    ...document.querySelectorAll(
      "#files [data-row], #files .closed, #files .undrawn"
    ),
  ].find((el) => el.getBoundingClientRect().bottom > top);
  const before = anchor?.getBoundingClientRect().top;
  const file = anchor?.closest(".file").id;
  const row = anchor?.dataset.row;
  render();
  if (!anchor) return;
  const after = document.querySelector(
    row ? `#${file} [data-row="${row}"]` : `#${file}`
  );
  if (after) scrollBy(0, after.getBoundingClientRect().top - before);
}
export function goToFile(i) {
  const d = currentDetail();
  const el = $("file-" + i);
  if (el.classList.contains("closed") && !isViewed(d, d.files[i]))
    setFileOpen(i, true);
  const scroll = () => $("file-" + i)?.scrollIntoView();
  scroll();
  markJump(i);
  // The bar that shows once the description is off screen changes how much of the top is covered.
  setTimeout(scroll, 80);
}
export function renderViewed(i) {
  const d = currentDetail();
  rerenderFile(i);
  $("viewed-count").textContent = viewedText(d);
  renderOpenState(d);
}
export const viewedText = (d) =>
  d.id
    ? ` · ${d.files.filter((f) => isViewed(d, f)).length}/${
        d.files.length
      } viewed`
    : "";
