import { $, esc, keepingFocus } from "../util.js";
import { currentDetail, isFileOpen, isViewed, st } from "../state.js";
import { groupOf, groupStyle, groupsIn, isMainGroup } from "../file-groups.js";
import { icon } from "./icons.js";

const STATUS2ICON = {
  added: ["fileAdd", "ok"],
  removed: ["fileDel", "bad"],
  renamed: ["fileMoved", ""],
};

export function treeToggle() {
  const text = st.treeOpen ? "Hide the file list" : "Show the file list";
  return `<button class="bare tree-toggle" data-act="toggle-tree" aria-expanded="${
    st.treeOpen
  }" aria-label="${text}" title="${text}">${icon(
    st.treeOpen ? "sidebarOpen" : "sidebar"
  )}</button>`;
}

export function fileTree(d) {
  return `<nav class="tree" id="tree" aria-label="Files changed"><input type="search" id="tree-filter" placeholder="Filter files…" aria-label="Filter files" value="${esc(
    st.treeFilter
  )}"><div id="tree-kinds">${kindsHtml(d)}</div><div id="tree-list">${treeList(
    d
  )}</div></nav>`;
}

export function renderTree(d) {
  const list = $("tree-list");
  if (!list) return;
  keepingFocus(() => (list.innerHTML = treeList(d)));
  markCurrentFile();
}

// What the colors mean; each kind opens or folds all its files.
export function renderKinds(d) {
  if ($("tree-kinds"))
    keepingFocus(() => ($("tree-kinds").innerHTML = kindsHtml(d)));
}
function kindsHtml(d) {
  const groups = groupsIn(d);
  if (groups.length < 2) return "";
  return `<div class="tr-kinds" role="group" aria-label="Kinds of files">${groups
    .map((group) => {
      const files = d.files.filter((f) => groupOf(f) === group);
      const open = files.some((f) => isFileOpen(d, f));
      return `<button data-act="toggle-kind" data-name="${esc(
        group.name
      )}" aria-pressed="${open}" style="${groupStyle(group)}" title="${
        open ? "Fold" : "Open"
      } these files in the page"><i></i>${esc(group.name)} ${
        files.length
      }</button>`;
    })
    .join("")}</div>`;
}

export function toggleFolder(path) {
  if (!st.treeClosed.delete(path)) st.treeClosed.add(path);
  renderTree(currentDetail());
}

function treeList(d) {
  const query = st.treeFilter.trim().toLowerCase();
  const files = d.files
    .map((file, index) => ({ file, index }))
    .filter(({ file }) => file.path.toLowerCase().includes(query));
  if (!files.length) return `<p class="mut tree-none">No file matches.</p>`;
  return folderHtml(toFolder(files), "", 0, d);
}

function toFolder(files) {
  const root = { folders: new Map(), files: [] };
  for (const item of files) {
    const names = item.file.path.split("/");
    item.name = names.pop();
    let folder = root;
    for (const name of names) {
      if (!folder.folders.has(name))
        folder.folders.set(name, { folders: new Map(), files: [] });
      folder = folder.folders.get(name);
    }
    folder.files.push(item);
  }
  return root;
}

function folderHtml(folder, parent, depth, d) {
  const folders = [...folder.folders].map(([name, child]) => {
    // Folders that only hold one folder share its line, as on GitHub.
    while (!child.files.length && child.folders.size === 1) {
      const [[childName, grandchild]] = child.folders;
      name += `/${childName}`;
      child = grandchild;
    }
    const path = `${parent}${name}/`;
    const closed = st.treeClosed.has(path);
    const group = groupOfFolder(child);
    return `<button class="tr-row tr-dir ${foldedClass(
      filesIn(child).some((f) => isFileOpen(d, f))
    )}" data-act="toggle-folder" data-path="${esc(
      path
    )}" aria-expanded="${!closed}" title="${esc(
      path
    )}" style="--d:${depth};${groupStyle(group)}"><span class="tr-c">${
      closed ? "▸" : "▾"
    }</span>${icon("folder")}<span class="tr-n">${esc(name)}</span></button>${
      closed ? "" : folderHtml(child, path, depth + 1, d)
    }`;
  });
  return (
    folders.join("") + folder.files.map((f) => fileRow(f, depth, d)).join("")
  );
}

// Lit while open in the page, dimmed while folded there.
const foldedClass = (isOpen) => (isOpen ? "" : "tr-folded");
const filesIn = (folder) => [
  ...folder.files.map(({ file }) => file),
  ...[...folder.folders.values()].flatMap(filesIn),
];
// A folder that holds main code is of that kind, whatever else it holds. None when it only mixes other kinds.
function groupOfFolder(folder) {
  const groups = new Set([
    ...folder.files.map(({ file }) => groupOf(file)),
    ...[...folder.folders.values()].map(groupOfFolder),
  ]);
  return groups.size === 1
    ? [...groups][0]
    : [...groups].find((group) => group && isMainGroup(group)) ?? null;
}

function fileRow({ file, index, name }, depth, d) {
  const [iconName, tone] = STATUS2ICON[file.status] ?? ["fileMod", ""];
  const viewed = isViewed(d, file);
  const group = groupOf(file);
  const comments = d.threads.filter(
    (t) => t.path === file.path && !t.resolved
  ).length;
  return `<button class="tr-row ${viewed ? "tr-viewed" : ""} ${foldedClass(
    isFileOpen(d, file)
  )}" data-act="go-to-file" data-index="${index}" title="${esc(
    file.path
  )}" style="--d:${depth};${groupStyle(
    group
  )}"><span class="tr-c"></span><span class="tr-i ${tone}">${icon(
    iconName
  )}</span><span class="tr-n">${esc(name)}</span>${
    comments
      ? `<span class="tr-m" title="Open conversations">${icon(
          "comment"
        )}${comments}</span>`
      : ""
  }${
    viewed ? `<span class="tr-m ok" title="Viewed">${icon("check")}</span>` : ""
  }</button>`;
}

let scheduled = false;
let jumpedTo = null; // index of the file just picked in the tree, until the person scrolls
export function watchCurrentFile() {
  markCurrentFile();
  addEventListener("scroll", scheduleMark, { passive: true });
  for (const type of ["wheel", "touchmove", "keydown"])
    addEventListener(type, forgetJump, { passive: true });
}
export function markJump(index) {
  jumpedTo = String(index);
  markCurrentFile();
}
export function forgetJump() {
  jumpedTo = null;
}
function scheduleMark() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    markCurrentFile();
  });
}
function markCurrentFile() {
  const list = $("tree-list");
  if (!list) return;
  const covered = $("files-head").getBoundingClientRect().bottom;
  const current = [...document.querySelectorAll(".file")].findLast(
    (el) => el.getBoundingClientRect().top <= covered + 40
  );
  // The last files may be too close to the bottom to reach the top.
  const index = jumpedTo ?? current?.id.slice(5);
  for (const row of list.querySelectorAll("[data-index]"))
    row.classList.toggle("tr-cur", row.dataset.index === index);
}
