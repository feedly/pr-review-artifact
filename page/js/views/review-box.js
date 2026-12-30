// The round approve button and the pen over the files. The pen moves the review bar there, so there is one draft.
import { $ } from "../util.js";
import { currentDetail, st } from "../state.js";
import { reviewBadge } from "./components.js";
import { icon } from "./icons.js";

export const reviewBoxHead = () =>
  st.reviewOpen
    ? `<div class="rv-h"><h3>Finish your review</h3><button class="bare" data-act="toggle-review" aria-label="Close" title="Close">${icon(
        "x"
      )}</button></div>`
    : "";

export function renderReviewButtons({ canApprove, approvedByMe, isBusy }) {
  const approve = !canApprove
    ? ""
    : approvedByMe && !st.pending.length
    ? `<span class="rv-done" role="img" aria-label="You approved" title="You approved">${reviewBadge(
        "APPROVED"
      )}</span>`
    : `<button class="quick" id="quick-approve" data-review="APPROVE" ${
        isBusy ? "disabled" : ""
      } aria-label="Approve" title="Approve in one click, with your review comment if you wrote one">${icon(
        "check"
      )}</button>`;
  const count = st.pending.length;
  $(
    "review-buttons"
  ).innerHTML = `${approve}<button id="review-toggle" data-act="toggle-review" aria-expanded="${
    st.reviewOpen
  }" aria-controls="rb" aria-label="Write a review${
    count ? `, ${count} pending` : ""
  }" title="Write a review: comment, approve or request changes">${icon(
    "compose"
  )}${count || ""}</button>`;
}

export function placeReviewBox() {
  const place = st.reviewOpen ? $("review-place") : $("main");
  if ($("rb").parentElement !== place) place.append($("rb"));
}

export function toggleReviewBox(renderBar) {
  st.reviewOpen = !st.reviewOpen;
  placeReviewBox();
  renderBar(currentDetail());
  $(st.reviewOpen ? "review-text" : "review-toggle").focus({
    preventScroll: true,
  });
}
