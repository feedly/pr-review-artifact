import { esc } from "../util.js";
import { st } from "../state.js";
import { REVIEW_VERBS, avatar, reviewBadge } from "./components.js";
import { icon } from "./icons.js";

export const isApprovedByMe = (d) =>
  d.timeline.some(
    (t) =>
      t.kind === "review" && t.author === d.viewer && t.state === "APPROVED"
  ) || st.approvedNow.has(`${d.repo}#${d.number}`);

function latestReviews(d) {
  const author2state = new Map();
  for (const t of d.timeline)
    if (t.kind === "review" && t.state !== "COMMENTED")
      author2state.set(t.author, t.state);
  return author2state;
}
const approversOf = (d) =>
  [...latestReviews(d)]
    .filter(([, state]) => state === "APPROVED")
    .map(([author]) => author);

export function reviewers(d) {
  const rows = [...latestReviews(d)]
    .map(
      ([a, s]) =>
        `<div class="who" title="${esc(a)} ${
          REVIEW_VERBS[s] || "reviewed"
        }">${avatar(a)} ${esc(a)} ${reviewBadge(s, "sm")}</div>`
    )
    .join("");
  return rows && verdict(d) + rows;
}
function verdict(d) {
  const approvals = approversOf(d).length;
  if (d.review_decision === "CHANGES_REQUESTED")
    return `<div class="verdict">${reviewBadge(
      "CHANGES_REQUESTED"
    )}<div><b>Changes requested</b></div></div>`;
  if (!approvals) return "";
  const title =
    d.review_decision === "APPROVED" ? "Approved" : "Review still required";
  return `<div class="verdict">${reviewBadge(
    "APPROVED"
  )}<div><b>${title}</b>${approvals} approval${
    approvals === 1 ? "" : "s"
  }</div></div>`;
}
// The verdict in a few words, for the bar over the sticky description. Empty when nobody decided yet.
export function shortVerdict(d) {
  if (d.review_decision === "CHANGES_REQUESTED")
    return `<span class="bad">${icon("x")}Changes requested</span>`;
  const approvers = approversOf(d);
  if (!isApprovedByMe(d) && !approvers.length) return "";
  const text = isApprovedByMe(d)
    ? "You approved"
    : approvers.length === 1
    ? `Approved by ${approvers[0]}`
    : `Approved by ${approvers.length}`;
  return `<span class="ok" title="${esc(
    approvers.length ? `Approved by ${approvers.join(", ")}` : text
  )}">${icon("check")}${esc(text)}</span>`;
}
