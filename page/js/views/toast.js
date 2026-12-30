import { $, safeUrl } from "../util.js";
import { st } from "../state.js";

let toastTimer;
// Just above the review box, aligned with its left edge, so it never covers the comment field.
function placeToast(t) {
  if (st.reviewOpen || !isReviewBarInView()) {
    t.style.left = "16px";
    t.style.bottom = "16px";
    return;
  }
  const box = $("rb").querySelector(".rb-in").getBoundingClientRect();
  t.style.left = box.left + "px";
  t.style.bottom = innerHeight - box.top + 8 + "px";
}
// In full screen it only shows after the last file.
function isReviewBarInView() {
  const rb = $("rb");
  return !!rb && !rb.hidden && rb.getBoundingClientRect().top < innerHeight;
}
export function toast(text, url) {
  const t = $("toast");
  t.textContent = text + " ";
  if (url && safeUrl(url) !== "#") {
    const a = document.createElement("a");
    a.href = safeUrl(url);
    a.textContent = "View on GitHub";
    t.append(a);
  }
  placeToast(t);
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 6000);
}
let askNoteTimer;
export function askNote(text) {
  const note = $("ask-note");
  if (!note || !isReviewBarInView()) {
    toast(text);
    return;
  }
  note.textContent = text;
  clearTimeout(askNoteTimer);
  askNoteTimer = setTimeout(() => (note.textContent = ""), 6000);
}
