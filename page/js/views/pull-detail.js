import { REVIEW_BOX, commentBox } from "./comment-box.js";
import { $, ago, esc, keepingFocus, safeUrl, store } from "../util.js";
import { draftKey, pullFromLists, repoOf, st } from "../state.js";
import { errorText } from "../actions.js";
import {
  avatar,
  backLink,
  checks,
  label,
  mountAll,
  repoColor,
  reviewBadge,
  outdatedServerNotice,
  setupNotice,
  polishButton,
} from "./components.js";
import { isApprovedByMe, reviewers } from "./reviewers.js";
import { renderTop } from "./top-bar.js";
import { hideStick, watchDescription } from "./sticky-description.js";
import { diffViewSwitch, viewedText, toggleAllText } from "./diff.js";
import {
  drawFilesOnScroll,
  filesHtml,
  rememberFileHeights,
} from "./files-on-scroll.js";
import { fullReviewToggle, showFullReview } from "./full-review.js";
import { fileTree, treeToggle, watchCurrentFile } from "./file-tree.js";
import { commentsToggle, renderCommentsPanel } from "./comments-panel.js";
import { commentBody, commentMenuButton } from "./comment-body.js";
import { reactions } from "./reactions.js";
import { claudeChatSlot } from "./claude-chat.js";
import { columnHandle } from "./column-width.js";
import {
  placeReviewBox,
  renderReviewButtons,
  reviewBoxHead,
} from "./review-box.js";
import { timelineHtml } from "./timeline.js";
import { mergeEnd, mergeSection } from "./merge-box.js";
import { stackSection } from "./stack.js";

export const renderDetail = () => keepingFocus(renderDetailNow);
function renderDetailNow() {
  renderTop();
  const repo = repoOf(st.view.repoKey).repo;
  const key = `${repo}#${st.view.number}`;
  const entry = st.details[key] || {};
  const main = $("main");
  const d = entry.data;
  renderCommentsPanel();
  const fromList = pullFromLists(repo, st.view.number);
  if (!d) {
    main.innerHTML =
      setupNotice() +
      backLink() +
      (fromList
        ? `<div class="dt"><h2>${esc(fromList.title)} <span>#${
            fromList.number
          }</span></h2></div>`
        : "") +
      (entry.error && !entry.loading
        ? `<p class="note">${esc(
            errorText(entry.error, "load this pull request")
          )}</p>`
        : `<p class="note"><span class="spin"></span> Loading the pull request…</p>`);
    hideStick();
    return;
  }
  const scroll = window.scrollY;
  rememberFileHeights();
  main.innerHTML = `${setupNotice()}${
    !d.id && !entry.loading ? outdatedServerNotice() : ""
  }<div class="topline">${backLink()}${claudeChatSlot(d, "text")}</div>
  <div class="dt"><h2>${esc(d.title)} <span>#${d.number}</span></h2>
  <div class="sub"><span class="state ${stateClass(d)}">${stateText(
    d
  )}</span><span class="rtag" style="--rc:${repoColor(d.repo)}">${esc(
    d.repo.split("/")[1]
  )}</span>
    ${avatar(d.author, "s")}<b>${esc(d.author)}</b> ${
    d.state === "MERGED"
      ? "merged"
      : d.state === "CLOSED"
      ? "wanted to merge"
      : "wants to merge"
  } ${d.commits} commit${
    d.commits === 1 ? "" : "s"
  } into <span class="ref">${esc(d.base)}</span> from <span class="ref">${esc(
    d.head
  )}</span>
    · <span class="add">+${d.additions}</span> <span class="del">−${
    d.deletions
  }</span> · <button class="linkish" data-act="jump-to-files">${
    d.changed_files
  } file${d.changed_files === 1 ? "" : "s"} ↓</button> · <a href="${esc(
    safeUrl(d.url)
  )}">Open on GitHub ↗</a></div></div>
  <div class="cols ${st.treeOpen ? "with-tree" : ""}"><div class="talk">
    <div class="tline"><div class="cmt" id="desc-box">${avatar(
      d.author
    )}<div class="box"><div class="box-h"><b>${esc(
    d.author
  )}</b> commented ${ago(d.created_at)}${commentMenuButton(
    d,
    "timeline"
  )}</div><div class="box-b">${commentBody(d, "timeline")}</div>${reactions(
    d
  )}</div></div>
    ${timelineHtml(d)}</div></div>
    <div class="files-area"><h3 id="files-head">${treeToggle()}<span>Files changed</span> <span class="mut">${
    d.changed_files
  } file${d.changed_files === 1 ? "" : "s"}<span id="viewed-count">${viewedText(
    d
  )}</span></span>${fullReviewToggle()}${diffViewSwitch()}<span class="rv-btns" id="review-buttons"></span>${claudeChatSlot(
    d,
    "files"
  )}${commentsToggle(d)}<button id="toggle-all">${toggleAllText(
    d
  )}</button></h3><div class="rv-place" id="review-place"></div>
    <div class="files-grid">${
      st.treeOpen ? fileTree(d) + columnHandle("tree") : ""
    }<div id="files">${filesHtml(d)}</div></div></div>${mergeEnd(d)}
  <aside class="side">
    ${mergeSection(d)}${stackSection(d)}
    <section><h4>Reviews</h4>${reviewers(d) || "No reviews yet"}</section>
    <section><h4>Checks</h4>${checks(d.checks) || "None"}</section>
    <section><h4>Labels</h4>${
      d.labels.map(label).join(" ") || "None yet"
    }</section>
  </aside></div>
  <div class="rb" id="rb" hidden></div>`;
  mountAll(main);
  showFullReview();
  window.scrollTo(0, scroll);
  watchDescription(d);
  drawFilesOnScroll();
  watchCurrentFile();
  placeReviewBox();
  renderReviewBar(d);
}
const STATE2PILL = {
  MERGED: ["merged-s", "Merged"],
  CLOSED: ["closed-s", "Closed"],
};
const stateClass = (d) =>
  d.is_draft && d.state === "OPEN" ? "draft-s" : STATE2PILL[d.state]?.[0] ?? "";
const stateText = (d) =>
  d.is_draft && d.state === "OPEN"
    ? "Draft"
    : STATE2PILL[d.state]?.[1] ?? "Open";
export function renderReviewBar(d) {
  const rb = $("rb");
  if (!st.mcp || st.hostDown) {
    rb.hidden = true;
    return;
  }
  const key = `${d.repo}#${d.number}`,
    busy = st.approving.has(key);
  const approvedByMe = isApprovedByMe(d);
  const canApprove = !d.viewer_is_author && d.state === "OPEN";
  renderReviewButtons({ canApprove, approvedByMe, isBusy: busy });
  const keep = document.activeElement?.id === "review-text";
  const text = $("review-text")?.value ?? store.get(draftKey("review"), "");
  rb.hidden = false;
  rb.innerHTML = `<div class="rb-in">${reviewBoxHead()}<div class="rb-text">${commentBox(
    {
      key: REVIEW_BOX,
      text,
      attributes: `id="review-text" placeholder="Leave a review comment (optional), then approve, comment or request changes" aria-label="Review comment"`,
    }
  )}</div>
    <div class="btns"><button class="ask" data-ask title="Open your Claude Code session about this pull request, or start one in your local clone of the repository">Ask Claude Code ↗</button>${polishButton(
      "review"
    )}<span class="ask-note" id="ask-note" role="status"></span>${
    st.pending.length
      ? `<span class="pc">${st.pending.length} pending line comment${
          st.pending.length > 1 ? "s" : ""
        }</span>`
      : ""
  }
    ${
      !canApprove
        ? ""
        : `<button class="danger" data-review="REQUEST_CHANGES" ${
            busy ? "disabled" : ""
          }>Request changes</button>`
    }
    <button data-review="COMMENT" ${busy ? "disabled" : ""}>Comment</button>
    ${
      !canApprove
        ? ""
        : approvedByMe && !st.pending.length
        ? `<span class="done">${reviewBadge(
            "APPROVED",
            st.celebrate === key ? "pop" : ""
          )}You approved</span>`
        : `<button class="primary" data-review="APPROVE" ${
            busy ? "disabled" : ""
          }>${busy ? "Sending…" : "Approve"}</button>`
    }</div></div>`;
  mountAll(rb);
  if (keep) $("review-text").focus();
}
