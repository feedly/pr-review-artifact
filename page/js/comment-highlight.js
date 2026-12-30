import { rangeToMarkdown } from "./quote.js";

let pressedBody = null; // the comment the pointer went down on

export function rememberPressedComment(target) {
  pressedBody = target.closest?.("[data-comment]") ?? null;
}

// The text highlighted in one comment: {body, markdown, range}. Comments are drawn in shadow roots, which
// window.getSelection() doesn't look into.
export function readCommentHighlight() {
  const root = pressedBody?.isConnected && pressedBody.shadowRoot;
  if (!root) return null;
  const range = selectedRangeIn(root);
  if (!range || !range.toString().trim()) return null;
  return { body: pressedBody, markdown: rangeToMarkdown(range), range };
}

// Clipped to the comment: a triple click, or a drag past the last line, ends outside.
function selectedRangeIn(root) {
  const selection = window.getSelection();
  if (!selection.getComposedRanges) {
    const inside = root.getSelection?.();
    return inside?.rangeCount ? inside.getRangeAt(0) : null;
  }
  const [selected] = selection.getComposedRanges({ shadowRoots: [root] });
  if (!selected) return null;
  const range = document.createRange();
  range.selectNodeContents(root.lastElementChild);
  if (root.contains(selected.startContainer))
    range.setStart(selected.startContainer, selected.startOffset);
  if (root.contains(selected.endContainer))
    range.setEnd(selected.endContainer, selected.endOffset);
  return range;
}
