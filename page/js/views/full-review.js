// Reviewing with only the files on screen: no description at the top, and the review bar waits after the last file.
import { $, store } from "../util.js";
import { st } from "../state.js";
import { keepingPlace } from "./diff.js";
import { icon } from "./icons.js";
import { foldStick } from "./sticky-description.js";

export function fullReviewToggle() {
  const text = st.fullReview
    ? "Keep the description and review bars in view"
    : "Full screen: the review bar moves after the last file";
  return `<button id="full-review" data-act="toggle-full-review" aria-pressed="${
    st.fullReview
  }" aria-label="${text}" title="${text}">${icon(
    st.fullReview ? "shrink" : "expand"
  )}</button>`;
}

export function toggleFullReview() {
  st.fullReview = !st.fullReview;
  store.set("full-review", st.fullReview);
  keepingPlace(() => {
    showFullReview();
    foldStick();
    $("full-review").outerHTML = fullReviewToggle();
  });
  $("full-review").focus({ preventScroll: true });
  const head = $("files-head");
  if (st.fullReview && head.getBoundingClientRect().top > 0)
    head.scrollIntoView();
}

export const showFullReview = () =>
  document.body.classList.toggle("full-review", st.fullReview);
