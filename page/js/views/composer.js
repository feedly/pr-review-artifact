import { esc } from "../util.js";
import { st } from "../state.js";
import { rangeText } from "../patch.js";
import { COMPOSER_DRAFT, commentBox } from "./comment-box.js";
import { avatar, polishButton } from "./components.js";

export function composerHtml(d) {
  const c = st.composer;
  const where = c.line ? rangeText(c) : "this file";
  const busy = st.busy.has(COMPOSER_DRAFT);
  const disabled = busy ? "disabled" : "";
  return `<div class="composer"><div class="cp-h">${avatar(
    d.viewer,
    "s"
  )}<b>Add a comment on ${esc(where)}</b></div>
    ${commentBox({
      key: COMPOSER_DRAFT,
      text: st.texts[COMPOSER_DRAFT] ?? "",
      attributes: `data-draft="${COMPOSER_DRAFT}" placeholder="Leave a comment" aria-label="Comment"`,
      suggestFor: c,
    })}
    <div class="cp-btns"><button class="ask" data-act="ask-about-lines" title="Open Claude Code with these lines, and what you typed as the question">Ask Claude Code ↗</button>${polishButton(
      "composer"
    )}<span class="grow"></span><button data-act="composer-cancel">Cancel</button><button data-act="comment-now" ${disabled} title="Publish this comment right away">${
    busy ? "Sending…" : "Comment"
  }</button><button class="primary" data-act="comment-later" ${disabled} title="Keep it until you submit your review">${
    st.pending.length ? "Add to review" : "Start a review"
  }</button></div></div>`;
}

export function focusComposer() {
  document
    .querySelector(`[data-draft="${COMPOSER_DRAFT}"]`)
    ?.focus({ preventScroll: true });
}
// Scrolls just enough for the bars at the top and the review box at the bottom not to cover the comment box.
export function revealComposer() {
  const composer = document.querySelector(".composer");
  if (!composer) return;
  const header = composer.closest(".file").querySelector(".fh");
  const above =
    header.getBoundingClientRect().bottom +
    12 -
    composer.getBoundingClientRect().top;
  if (above > 0) {
    scrollBy({ top: -above });
    return;
  }
  const bar = document.getElementById("rb");
  const limit = bar.hidden ? innerHeight : bar.getBoundingClientRect().top;
  const hidden = composer.getBoundingClientRect().bottom + 12 - limit;
  if (hidden > 0) scrollBy({ top: hidden });
}
