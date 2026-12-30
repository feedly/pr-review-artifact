// Completes ":name" into an emoji, in every box a comment is written in.
import { $, esc } from "./util.js";

const SUGGESTIONS_MAX = 6;
// After a letter or digit, as in "10:30" or "http:", a colon starts no emoji.
const TYPED_NAME = /(?:^|[^\w:/]):([a-z0-9_+-]{2,})$/i;
// What a box's text needs to wrap in the same places in a copy of it.
const TEXT_STYLES = [
  "font",
  "letterSpacing",
  "lineHeight",
  "padding",
  "border",
  "boxSizing",
  "textIndent",
  "tabSize",
];

let names = null; // [{name, emoji}], loaded at the first ":"
let shown = null; // {box, start, end, matches, picked}

export function listenToEmojiNames() {
  document.addEventListener("input", (e) => {
    if (e.target.matches("textarea")) suggest(e.target);
  });
  // Before the other listeners: the keys that move in the menu do nothing else.
  document.addEventListener("keydown", pressKey, { capture: true });
  document.addEventListener("focusout", close);
  document.addEventListener("scroll", close, { capture: true, passive: true });
  // Not a click, which would take the focus out of the box.
  $("emoji-menu").addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const option = e.target.closest("[data-index]");
    if (option) insert(+option.dataset.index);
  });
}

async function suggest(box) {
  const typed = typedName(box);
  if (!typed) return close();
  names ??= await loadNames();
  // More may have been typed while the names were loading.
  const current = document.activeElement === box && typedName(box);
  const matches = current ? matchesOf(current.name) : [];
  if (!matches.length) return close();
  shown = { box, ...current, matches, picked: 0 };
  render();
}
async function loadNames() {
  const { EMOJI_NAMES } = await import("./emoji-names.js");
  return EMOJI_NAMES.split("\n").map((line) => {
    const [name, emoji] = line.split(" ");
    return { name, emoji };
  });
}

function typedName(box) {
  const { selectionStart: end, selectionEnd, value } = box;
  if (end !== selectionEnd) return null;
  const [, name] = value.slice(0, end).match(TYPED_NAME) ?? [];
  return name
    ? { name: name.toLowerCase(), start: end - name.length - 1, end }
    : null;
}

// Names that start with it, then those with a word that does, then those that hold it; the shortest first.
function matchesOf(typed) {
  const rankOf = (name) =>
    name.startsWith(typed)
      ? 0
      : name.includes(`_${typed}`)
      ? 1
      : name.includes(typed)
      ? 2
      : 3;
  return names
    .map((item) => ({ ...item, rank: rankOf(item.name) }))
    .filter(({ rank }) => rank < 3)
    .sort((a, b) => a.rank - b.rank || a.name.length - b.name.length)
    .slice(0, SUGGESTIONS_MAX);
}

function pressKey(e) {
  if (!shown || e.isComposing) return;
  const { matches, picked } = shown;
  const KEY2ACTION = {
    ArrowDown: () => pick((picked + 1) % matches.length),
    ArrowUp: () => pick((picked - 1 + matches.length) % matches.length),
    Enter: () => insert(picked),
    Tab: () => insert(picked),
    Escape: close,
  };
  const isShortcut = e.metaKey || e.ctrlKey || e.altKey || e.shiftKey;
  const action = !isShortcut && KEY2ACTION[e.key];
  if (!action) {
    // The cursor is about to leave the name.
    if (/^(Arrow|Home|End|Page)/.test(e.key)) close();
    return;
  }
  e.preventDefault();
  e.stopImmediatePropagation();
  action();
}
function pick(index) {
  shown.picked = index;
  render();
}
function insert(index) {
  const { box, start, end, matches } = shown;
  close();
  box.setSelectionRange(start, end);
  // Unlike a change of the value, this can be undone with the keyboard. It sends the input event too.
  document.execCommand("insertText", false, `${matches[index].emoji} `);
}
function close() {
  if (!shown) return;
  shown = null;
  $("emoji-menu").hidden = true;
}

function render() {
  const { box, start, matches, picked } = shown;
  const menu = $("emoji-menu");
  menu.innerHTML = matches
    .map(
      ({ name, emoji }, index) =>
        `<div role="option" data-index="${index}" aria-selected="${
          index === picked
        }"><span>${emoji}</span>${esc(name)}</div>`
    )
    .join("");
  menu.hidden = false;
  const { left, top, bottom } = placeOfCharacter(box, start);
  const fitsBelow = bottom + menu.offsetHeight < innerHeight - 8;
  menu.style.left = `${Math.min(left, innerWidth - menu.offsetWidth - 8)}px`;
  menu.style.top = `${fitsBelow ? bottom : top - menu.offsetHeight}px`;
}
// A box doesn't tell where its characters are: they are measured in a copy of it.
function placeOfCharacter(box, index) {
  const copy = document.createElement("div");
  const style = getComputedStyle(box);
  for (const name of TEXT_STYLES) copy.style[name] = style[name];
  Object.assign(copy.style, {
    position: "fixed",
    visibility: "hidden",
    whiteSpace: "pre-wrap",
    overflowWrap: "break-word",
    width: `${box.offsetWidth}px`,
  });
  const mark = document.createElement("span");
  mark.textContent = ":";
  copy.append(box.value.slice(0, index), mark);
  document.body.append(copy);
  const { offsetLeft, offsetTop, offsetHeight } = mark;
  copy.remove();
  const frame = box.getBoundingClientRect();
  const top = frame.top + offsetTop - box.scrollTop;
  return { left: frame.left + offsetLeft, top, bottom: top + offsetHeight + 4 };
}
