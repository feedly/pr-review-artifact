import { $, esc, store } from "../util.js";
import { currentDetail, st } from "../state.js";
import { mountAll } from "./components.js";
import { goToFile, keepingPlace, setFileOpen } from "./diff.js";
import { markJump } from "./file-tree.js";
import { columnHandle } from "./column-width.js";
import { icon } from "./icons.js";
import { threadCard } from "./thread-card.js";

// Narrower, the panel covers the page instead of pushing it: the same width as in css/comments-panel.css.
const COVERING = matchMedia("(max-width: 1100px)");
const FLASH_MS = 1600;

const FILTER2VIEW = {
  all: {
    text: "All",
    isShown: () => true,
    none: "No comment on the code yet.",
  },
  unresolved: {
    text: "Unresolved",
    isShown: (t) => !t.resolved,
    none: "Every conversation is resolved.",
  },
  mine: {
    text: "Mine",
    isShown: (t, d) => t.comments.some((c) => c.author === d.viewer),
    none: "You haven't commented on the code.",
  },
};

export function commentsToggle(d) {
  const count = countUnresolved(d);
  const text = st.commentsOpen ? "Hide the comments" : "Show the comments";
  return `<button class="comments-toggle" id="comments-toggle" data-act="toggle-comments" aria-expanded="${
    st.commentsOpen
  }" aria-controls="comments" aria-label="${text}, ${count} unresolved" title="${text}">${icon(
    "comment"
  )}${count || ""}</button>`;
}

// Out of the page's main part, so a refresh keeps where it was scrolled.
export function renderCommentsPanel() {
  const panel = $("comments");
  const d = st.view && currentDetail();
  const isOpen = !!d && st.commentsOpen;
  panel.hidden = !isOpen;
  document.body.classList.toggle("with-comments", isOpen);
  if (!isOpen) return;
  const scroll = $("comments-list")?.scrollTop ?? 0;
  const { isShown, none } =
    FILTER2VIEW[d.threads.length ? st.commentsFilter : "all"];
  const threads = inFileOrder(d).filter((t) => isShown(t, d));
  panel.innerHTML = `${columnHandle("comments")}<div class="cs-h"><h3>${icon(
    "comment"
  )}Comments</h3><button class="bare" data-act="toggle-comments" aria-label="Hide the comments" title="Hide the comments">${icon(
    "x"
  )}</button></div>${filterSwitch(d)}<div class="cs-list" id="comments-list">${
    threads.map((t) => threadCard(t, d, "panel")).join("") ||
    `<p class="mut cs-none">${none}</p>`
  }</div>`;
  mountAll(panel);
  $("comments-list").scrollTop = scroll;
}

export function toggleCommentsPanel() {
  st.commentsOpen = !st.commentsOpen;
  store.set("comments-open", st.commentsOpen);
  keepingPlace(() => {
    $("comments-toggle").outerHTML = commentsToggle(currentDetail());
    renderCommentsPanel();
  });
  if (!st.commentsOpen) $("comments-toggle").focus({ preventScroll: true });
}

export function setCommentsFilter(filter) {
  st.commentsFilter = filter;
  store.set("comments-filter", filter);
  renderCommentsPanel();
  $("comments-list").scrollTop = 0;
  $("comments")
    .querySelector("[data-act=comments-filter][aria-pressed=true]")
    .focus({ preventScroll: true });
}

export function goToThread(id) {
  const d = currentDetail();
  const { path } = d.threads.find((t) => t.id === id);
  const index = d.files.findIndex((f) => f.path === path);
  if (COVERING.matches && st.commentsOpen) toggleCommentsPanel();
  // Draws its diff too, when it is still an empty box.
  setFileOpen(index, true);
  const find = () =>
    document.querySelector(`#files [data-thread="${CSS.escape(id)}"]`);
  if (!find()) {
    goToFile(index);
    return;
  }
  const scroll = () => find()?.scrollIntoView({ block: "center" });
  scroll();
  markJump(index);
  // The files above get drawn meanwhile, and the bar over the page may show: both move the thread.
  setTimeout(() => {
    scroll();
    flash(find());
  }, 80);
}

const countUnresolved = (d) => d.threads.filter((t) => !t.resolved).length;

function inFileOrder(d) {
  const path2index = new Map(d.files.map((f, index) => [f.path, index]));
  const indexOf = (t) => path2index.get(t.path) ?? d.files.length;
  const lineOf = (t) => t.line ?? t.original_line ?? 0;
  return [...d.threads].sort(
    (left, right) =>
      indexOf(left) - indexOf(right) || lineOf(left) - lineOf(right)
  );
}

function filterSwitch(d) {
  const buttons = Object.entries(FILTER2VIEW).map(([filter, { text }]) => {
    const count = filter === "unresolved" && countUnresolved(d);
    return `<button data-act="comments-filter" data-filter="${filter}" aria-pressed="${
      st.commentsFilter === filter
    }">${esc(text)}${
      count ? `<span class="count">${count}</span>` : ""
    }</button>`;
  });
  return `<div class="cs-f" role="group" aria-label="Show">${buttons.join(
    ""
  )}</div>`;
}

function flash(el) {
  if (!el) return;
  el.classList.add("flash");
  setTimeout(() => el.classList.remove("flash"), FLASH_MS);
}
