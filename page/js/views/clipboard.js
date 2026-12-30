import { $, esc, store } from "../util.js";
import { st } from "../state.js";
import { pullHash } from "../router.js";
import { chatTip } from "./claude-chat.js";
import { avatar } from "./components.js";
import { icon } from "./icons.js";

const STATE2ICON = {
  OPEN: ["pr", "s-open"],
  MERGED: ["merged", "s-merged"],
  CLOSED: ["prClosed", "s-closed"],
};

// Everything that sticks to the top goes under the bar, wherever the page is scrolled.
new ResizeObserver(([{ target }]) => makeRoom(target.offsetHeight)).observe(
  $("clip")
);
let roomHeight = 0;
function makeRoom(height) {
  if (height === roomHeight) return;
  const { style } = document.documentElement;
  const isScrolled = scrollY > 0;
  style.setProperty("--clip-height", `${height}px`);
  // What is being read stays where it is.
  if (isScrolled) scrollBy(0, height - roomHeight);
  roomHeight = height;
}

let shownHtml = "";
export function renderClipboard() {
  const bar = $("clip");
  // Opened: it isn't offered again after leaving that pull request.
  if (st.clipboard && location.hash === hashOf(st.clipboard)) dismiss();
  const html = clipboardHtml();
  if (html === shownHtml) return;
  shownHtml = html;
  bar.hidden = !html;
  bar.innerHTML = html;
}

export function dismissClipboard() {
  dismiss();
  renderClipboard();
}
// Once something else is copied, the same link can be offered again.
export function forgetDismissed() {
  const { clipboard, clipboardDismissed } = st;
  if (!clipboardDismissed) return;
  if (clipboard && clipboardKey(clipboard) === clipboardDismissed) return;
  setDismissed(null);
}
const dismiss = () => setDismissed(clipboardKey(st.clipboard));
function setDismissed(key) {
  st.clipboardDismissed = key;
  store.set("clipboard-dismissed", key);
}

const clipboardKey = (p) => `${p.repo}#${p.number}`;
const hashOf = (p) => pullHash(p.repo, p.number);

function clipboardHtml() {
  const p = st.clipboard;
  const hash = p && hashOf(p);
  if (!hash || st.clipboardDismissed === clipboardKey(p)) return "";
  const [name, tone] = STATE2ICON[p.state];
  return `<div class="clip-in"><span class="clip-tag">${icon(
    "link"
  )} You copied a link</span>${avatar(
    p.author,
    "s"
  )}<span class="sicon ${tone}">${icon(
    name
  )}</span><a class="clip-t" href="${hash}" title="${esc(p.title)}">${esc(
    p.title
  )}</a><span class="mut clip-n">${esc(p.repo.split("/")[1])} #${
    p.number
  }</span><span class="clip-btns">${claudeButton(
    p
  )}<a class="clip-go" href="${hash}">Open it here</a></span><button class="bare" data-act="dismiss-clipboard" aria-label="Hide this link" title="Hide this link">${icon(
    "x"
  )}</button></div>`;
}

// An older server doesn't send the branches, which a new chat is told about.
function claudeButton(p) {
  if (!p.head) return "";
  const tip = p.claude_chat
    ? chatTip(p.claude_chat)
    : "Start a Claude Code chat about it";
  return `<button class="clip-claude" data-act="ask-about-clipboard" title="${esc(
    tip
  )}">${icon("claude")}<span>${
    p.claude_chat ? "Claude chat" : "Ask Claude"
  }</span></button>`;
}
