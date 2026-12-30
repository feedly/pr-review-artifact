import { $, store } from "./util.js";
import { currentDetail, draftKey, st } from "./state.js";
import { askClaudeAboutText, deleteComment, updateComment } from "./actions.js";
import { takeHighlight } from "./line-selection.js";
import { quoteOf } from "./quote.js";
import { editDraftKey } from "./views/comment-body.js";
import { showWriting } from "./views/comment-box.js";
import { icon } from "./views/icons.js";
import { renderDetail } from "./views/pull-detail.js";
import { findSubject } from "./views/reactions.js";
import { toggleStick } from "./views/sticky-description.js";
import { toast } from "./views/toast.js";

let menuButton = null; // the ••• button whose menu is open

export const COMMENT_ACTIONS = {
  "comment-menu": toggleCommentMenu,
  "copy-link": () => copy(menuSubject().url, "Link copied"),
  "copy-markdown": () => copy(menuSubject().body, "Markdown copied"),
  "quote-comment": () => {
    const { body } = menuSubject();
    quoteInReply(menuButton, quoteOf(body));
  },
  "edit-comment": () => {
    const { id, body } = menuSubject();
    startEditing(id, menuButton.dataset.place, body);
  },
  "delete-ask": () => showCommentMenu(deleteItems()),
  "delete-comment": () => deleteComment(menuSubject()),
  "delete-cancel": () => {},
  "edit-pending": (el) => {
    const { id, body } = st.pending.find((p) => p.id === el.dataset.pending);
    startEditing(id, "pending", body);
  },
  "cancel-edit": stopEditing,
  "save-edit": saveEdit,
  "quote-highlight": () => {
    const { body, markdown } = takeHighlight();
    quoteInReply(body, quoteOf(markdown));
  },
  "ask-about-text": () => {
    const { body, markdown } = takeHighlight();
    const d = currentDetail();
    const subject = findSubject(d, body.dataset.comment);
    askClaudeAboutText(
      d,
      subject === d ? "the description" : `a comment by ${subject.author}`,
      quoteOf(markdown)
    );
  },
};

export function closeCommentMenu() {
  if ($("comment-menu").hidden) return;
  $("comment-menu").hidden = true;
  menuButton.setAttribute("aria-expanded", "false");
}

const menuSubject = () =>
  findSubject(currentDetail(), menuButton.dataset.subject);

function toggleCommentMenu(button) {
  const wasOpen = !$("comment-menu").hidden && menuButton === button;
  closeCommentMenu();
  if (wasOpen) return;
  menuButton = button;
  showCommentMenu(menuItems(menuSubject()));
}
function showCommentMenu(html) {
  const menu = $("comment-menu");
  menu.innerHTML = html;
  menu.hidden = false;
  menuButton.setAttribute("aria-expanded", "true");
  const { right, bottom, top } = menuButton.getBoundingClientRect();
  const below = bottom + 4;
  menu.style.left = `${Math.max(8, right - menu.offsetWidth)}px`;
  menu.style.top = `${
    below + menu.offsetHeight > innerHeight - 8
      ? top - menu.offsetHeight - 4
      : below
  }px`;
  menu.querySelector("button").focus({ preventScroll: true });
}
function menuItems(subject) {
  const isDescription = subject === currentDetail();
  return [
    item("copy-link", "link", "Copy link"),
    item("copy-markdown", "markdown", "Copy Markdown"),
    // A whole description is too long to quote: highlighting a part of it offers that.
    isDescription ? "" : item("quote-comment", "quote", "Quote reply"),
    subject.can_edit || subject.can_delete ? "<hr>" : "",
    subject.can_edit ? item("edit-comment", "pencil", "Edit") : "",
    subject.can_delete ? item("delete-ask", "trash", "Delete", "danger") : "",
  ].join("");
}
const deleteItems = () =>
  `<p>Delete this comment for everyone?</p>${item(
    "delete-cancel",
    "x",
    "Keep it"
  )}${item("delete-comment", "trash", "Delete", "danger")}`;
const item = (act, iconName, text, tone = "") =>
  `<button role="menuitem" class="${tone}" data-act="${act}">${icon(
    iconName
  )}${text}</button>`;

async function copy(text, done) {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    toast("Couldn't copy it.");
  }
}

// In the conversation it comes from, or else in the review box.
function quoteInReply(from, quote) {
  const thread = from.closest("[data-thread]");
  if (st.stickOpen) toggleStick();
  const box = thread?.querySelector("textarea.reply") ?? $("review-text");
  showWriting(box);
  const typed = box.value.trimEnd();
  box.value = `${typed ? `${typed}\n\n` : ""}${quote}\n\n`;
  box.dispatchEvent(new Event("input", { bubbles: true }));
  box.focus({ preventScroll: true });
  box.setSelectionRange(box.value.length, box.value.length);
  box.scrollTop = box.scrollHeight;
  if (box.id !== "review-text" || (st.fullReview && !st.reviewOpen))
    box.scrollIntoView({ block: "center" });
}

function startEditing(id, place, body) {
  st.texts[editDraftKey(id)] = body;
  st.editing = { id, place };
  renderDetail();
  const box = document.querySelector(
    `[data-draft="${CSS.escape(editDraftKey(id))}"]`
  );
  box.focus({ preventScroll: true });
}
function stopEditing() {
  delete st.texts[editDraftKey(st.editing.id)];
  st.editing = null;
  renderDetail();
}
async function saveEdit() {
  const { editing } = st;
  const d = currentDetail();
  const key = editDraftKey(editing.id);
  const body = st.texts[key].trim();
  const subject = findSubject(d, editing.id);
  if (!body && subject !== d) {
    toast("A comment can't be empty.");
    return;
  }
  if (editing.place === "pending") {
    st.pending.find((p) => p.id === editing.id).body = body;
    store.set(draftKey("inline"), st.pending);
    stopEditing();
    return;
  }
  const saved = await updateComment(subject, body, key);
  if (st.editing !== editing) return;
  if (saved) stopEditing();
  else renderDetail();
}
