import { ago, esc, safeUrl } from "../util.js";
import { pullHash } from "../router.js";
import { REVIEW_VERBS, avatar, label, reviewBadge } from "./components.js";
import { commentBody, commentMenuButton } from "./comment-body.js";
import { icon } from "./icons.js";
import { reactions } from "./reactions.js";
import { threadCard } from "./thread-card.js";
import { botTag } from "./threads.js";

export function timelineHtml(d) {
  const omitted = d.timeline_omitted
    ? eventRow(
        "commit",
        "",
        `${d.timeline_omitted} earlier events. <a href="${esc(
          safeUrl(d.url)
        )}">See them on GitHub ↗</a>`
      )
    : "";
  return omitted + d.timeline.map((t) => KIND2HTML[t.kind](t, d)).join("");
}

const KIND2HTML = {
  comment: commentItem,
  review: reviewItem,
  commit: commitItem,
  event: eventItem,
};

const hasText = (html) =>
  !!html && (/<img/.test(html) || !!html.replace(/<[^>]+>/g, "").trim());
const bodyBox = (t) => `<div class="box-b">${commentBody(t, "timeline")}</div>`;

function commentItem(t) {
  return `<div class="cmt">${avatar(
    t.author
  )}<div class="box"><div class="box-h"><b>${esc(t.author)}</b>${botTag(
    t
  )} commented ${ago(t.at)}${commentMenuButton(t, "timeline")}</div>${bodyBox(
    t
  )}${reactions(t)}</div></div>`;
}

function reviewItem(t, d) {
  const tone =
    t.state === "APPROVED"
      ? "ok"
      : t.state === "CHANGES_REQUESTED"
      ? "bad"
      : "";
  const behalf = t.on_behalf_of?.length
    ? ` on behalf of <b>${esc(t.on_behalf_of.join(", "))}</b>`
    : "";
  const head = `<div class="evt">${avatar(t.author)}${reviewBadge(
    t.state
  )}<div><b>${esc(t.author)}</b>${botTag(t)} <span class="${tone}">${
    REVIEW_VERBS[t.state] || "reviewed"
  }</span>${behalf} ${ago(t.at)}</div></div>`;
  const body = hasText(t.body_html)
    ? `<div class="box evb">${commentMenuButton(t, "timeline")}${bodyBox(
        t
      )}${reactions(t)}</div>`
    : "";
  const threads = t.id ? d.threads.filter((th) => th.review_id === t.id) : [];
  return (
    head + body + threads.map((th) => threadCard(th, d, "timeline")).join("")
  );
}

const CHECKS_STATE2HTML = {
  SUCCESS: `<span class="ok" title="Checks passed">✓</span>`,
  FAILURE: `<span class="bad" title="Checks failed">✕</span>`,
  ERROR: `<span class="bad" title="Checks failed">✕</span>`,
  PENDING: `<span class="pend" title="Checks are running">●</span>`,
};
function commitItem(t) {
  const who = t.authors.join(", ");
  return eventRow(
    "commit",
    "",
    `<span class="commit"><span title="${esc(who)}">${t.authors
      .map((login) => avatar(login, "xs"))
      .join("")}</span><a class="commit-t" href="${esc(
      safeUrl(t.url)
    )}" title="${esc(`${t.title}\n\n${t.body}`.trim())}">${esc(t.title)}</a>${
      t.verified ? `<span class="verified">Verified</span>` : ""
    }${CHECKS_STATE2HTML[t.checks_state] ?? ""}<a class="sha" href="${esc(
      safeUrl(t.url)
    )}">${esc(t.sha)}</a></span>`
  );
}

const names = (list) => list.map((name) => `<b>${esc(name)}</b>`).join(", ");
const labelsText = (t) =>
  `${t.labels.map(label).join(" ")} label${t.labels.length > 1 ? "s" : ""}`;
const ref = (name) => `<span class="ref">${esc(name)}</span>`;
const EVENT_TYPE2VIEW = {
  ReviewRequestedEvent: [
    "eye",
    (t) => `requested a review from ${names(t.reviewers)}`,
  ],
  ReviewRequestRemovedEvent: [
    "eye",
    (t) => `removed the review request for ${names(t.reviewers)}`,
  ],
  ReviewDismissedEvent: ["x", () => "dismissed a review"],
  LabeledEvent: ["tag", (t) => `added the ${labelsText(t)}`],
  UnlabeledEvent: ["tag", (t) => `removed the ${labelsText(t)}`],
  RenamedTitleEvent: [
    "pencil",
    (t) => `changed the title <del>${esc(t.from)}</del> <b>${esc(t.to)}</b>`,
  ],
  CrossReferencedEvent: ["crossRef", (t) => `mentioned this pull request`],
  HeadRefForcePushedEvent: [
    "push",
    (t) =>
      `force-pushed the branch${
        t.from && t.to ? ` from ${ref(t.from)} to ${ref(t.to)}` : ""
      }`,
  ],
  BaseRefChangedEvent: [
    "pr",
    (t) => `changed the base branch from ${ref(t.from)} to ${ref(t.to)}`,
  ],
  MergedEvent: [
    "merged",
    (t) => `merged${t.sha ? ` commit ${ref(t.sha)}` : ""} into ${ref(t.to)}`,
    "merged-b",
  ],
  AssignedEvent: ["person", (t) => `assigned ${names([t.assignee])}`],
  UnassignedEvent: ["person", (t) => `unassigned ${names([t.assignee])}`],
  ClosedEvent: ["prClosed", () => "closed this", "bad-b"],
  ReopenedEvent: ["pr", () => "reopened this", "ok-b"],
  ReadyForReviewEvent: ["eye", () => "marked this as ready for review"],
  ConvertToDraftEvent: ["draft", () => "marked this as a draft"],
  HeadRefDeletedEvent: ["x", () => "deleted the branch"],
  HeadRefRestoredEvent: ["pr", () => "restored the branch"],
  AutoMergeEnabledEvent: ["merged", () => "enabled auto-merge"],
  AutoMergeDisabledEvent: ["merged", () => "disabled auto-merge"],
};
function eventItem(t) {
  const [iconName, describe, tone = ""] = EVENT_TYPE2VIEW[t.type];
  return eventRow(
    iconName,
    tone,
    `${avatar(t.author, "s")} <b>${esc(t.author)}</b>${botTag(t)} ${describe(
      t
    )} ${ago(t.at)}${t.source ? linkedItem(t.source) : ""}`
  );
}
const eventRow = (iconName, tone, html) =>
  `<div class="evt small-e"><span></span><span class="bdg ${tone}">${icon(
    iconName
  )}</span><div>${html}</div></div>`;

const LINKED_STATE2TONE = {
  OPEN: ["", "Open"],
  MERGED: ["merged-s", "Merged"],
  CLOSED: ["closed-s", "Closed"],
};
function linkedItem(source) {
  const [tone, text] = LINKED_STATE2TONE[source.state];
  const hash = source.is_pull && pullHash(source.repo, source.number);
  const draft = source.is_draft && source.state === "OPEN";
  return `<div class="linked"><a href="${
    hash || esc(safeUrl(source.url))
  }">${esc(source.title)} <span class="mut">${esc(source.repo)}#${
    source.number
  }</span></a><span class="state mini-s ${draft ? "draft-s" : tone}">${
    draft ? "Draft" : text
  }</span></div>`;
}
