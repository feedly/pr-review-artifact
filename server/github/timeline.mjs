// A pull request's timeline: comments, reviews, commits and events.
import { ACTOR_FIELDS, summarizeMessage } from "./messages.mjs";

const LINKED_FIELDS = "number title state url repository{nameWithOwner}";

// Each timeline event the page shows: its GraphQL type, the fields it needs, and what it becomes.
// Comments, reviews and commits have their own summaries, in buildTimeline.
const EVENT_TYPE2SPEC = {
  ReviewRequestedEvent: {
    fields:
      "requestedReviewer{...on User{login} ...on Bot{login} ...on Mannequin{login} ...on Team{combinedSlug}}",
    summarize: (node) => ({ reviewers: [reviewerName(node)] }),
  },
  ReviewRequestRemovedEvent: {
    fields:
      "requestedReviewer{...on User{login} ...on Bot{login} ...on Mannequin{login} ...on Team{combinedSlug}}",
    summarize: (node) => ({ reviewers: [reviewerName(node)] }),
  },
  ReviewDismissedEvent: { fields: "dismissalMessage" },
  LabeledEvent: {
    fields: "label{name color}",
    summarize: (node) => ({ labels: [node.label] }),
  },
  UnlabeledEvent: {
    fields: "label{name color}",
    summarize: (node) => ({ labels: [node.label] }),
  },
  RenamedTitleEvent: {
    fields: "previousTitle currentTitle",
    summarize: (node) => ({ from: node.previousTitle, to: node.currentTitle }),
  },
  CrossReferencedEvent: {
    fields: `source{...on PullRequest{isDraft ${LINKED_FIELDS}} ...on Issue{${LINKED_FIELDS}}}`,
    summarize: (node) => ({ source: summarizeLinked(node.source) }),
  },
  HeadRefForcePushedEvent: {
    fields: "beforeCommit{abbreviatedOid} afterCommit{abbreviatedOid}",
    summarize: (node) => ({
      from: node.beforeCommit?.abbreviatedOid ?? null,
      to: node.afterCommit?.abbreviatedOid ?? null,
    }),
  },
  BaseRefChangedEvent: {
    fields: "previousRefName currentRefName",
    summarize: (node) => ({
      from: node.previousRefName,
      to: node.currentRefName,
    }),
  },
  MergedEvent: {
    fields: "mergeRefName commit{abbreviatedOid}",
    summarize: (node) => ({
      to: node.mergeRefName,
      sha: node.commit?.abbreviatedOid ?? null,
    }),
  },
  AssignedEvent: {
    fields: "assignee{...on Actor{login}}",
    summarize: (node) => ({ assignee: node.assignee?.login ?? "ghost" }),
  },
  UnassignedEvent: {
    fields: "assignee{...on Actor{login}}",
    summarize: (node) => ({ assignee: node.assignee?.login ?? "ghost" }),
  },
  ClosedEvent: {},
  ReopenedEvent: {},
  ReadyForReviewEvent: {},
  ConvertToDraftEvent: {},
  HeadRefDeletedEvent: {},
  HeadRefRestoredEvent: {},
  AutoMergeEnabledEvent: {},
  AutoMergeDisabledEvent: {},
};

const toItemType = (typeName) =>
  typeName.replace(/(?<=[a-z])(?=[A-Z])/g, "_").toUpperCase();

export const TIMELINE_ITEM_TYPES = [
  "IssueComment",
  "PullRequestReview",
  "PullRequestCommit",
  ...Object.keys(EVENT_TYPE2SPEC),
].map(toItemType);

export const EVENT_FRAGMENTS = Object.entries(EVENT_TYPE2SPEC).map(
  ([type, { fields = "" }]) =>
    `...on ${type}{createdAt actor{${ACTOR_FIELDS}} ${fields}}`
);

export function timelineUsers(node) {
  if (node.commit?.authors) return node.commit.authors.nodes.map((a) => a.user);
  return [node.author, node.actor];
}

export function buildTimeline(pull) {
  const reviewsWithThreads = new Set(
    pull.reviewThreads.nodes.map(
      (thread) => thread.comments.nodes[0]?.pullRequestReview?.id
    )
  );
  const items = pull.timelineItems.nodes
    .filter((node, index, nodes) => !isClosedByMerge(node, nodes[index - 1]))
    .filter((node) => isShown(node, reviewsWithThreads))
    .map(summarizeTimelineNode);
  return mergeRepeatedEvents(items);
}

// Merging also closes the pull request: the merge says it all.
const isClosedByMerge = (node, previous) =>
  node.__typename === "ClosedEvent" && previous?.__typename === "MergedEvent";

// Replying to a thread makes an empty review, which GitHub's page hides too: the reply shows in its thread.
function isShown(node, reviewsWithThreads) {
  if (node.__typename === "CrossReferencedEvent") return !!node.source?.number;
  if (node.__typename !== "PullRequestReview") return true;
  if (node.state === "PENDING") return false;
  return (
    node.state !== "COMMENTED" ||
    !!node.bodyHTML ||
    reviewsWithThreads.has(node.id)
  );
}

function summarizeTimelineNode(node) {
  switch (node.__typename) {
    case "IssueComment":
      return { kind: "comment", at: node.createdAt, ...summarizeMessage(node) };
    case "PullRequestReview":
      return {
        kind: "review",
        state: node.state,
        at: node.submittedAt,
        on_behalf_of: node.onBehalfOf.nodes.map((team) => team.combinedSlug),
        ...summarizeMessage(node),
      };
    case "PullRequestCommit":
      return summarizeCommit(node.commit);
    default:
      return {
        kind: "event",
        type: node.__typename,
        at: node.createdAt,
        author: node.actor?.login ?? "ghost",
        is_bot: node.actor?.__typename === "Bot",
        ...EVENT_TYPE2SPEC[node.__typename].summarize?.(node),
      };
  }
}

function summarizeCommit(commit) {
  return {
    kind: "commit",
    at: commit.committedDate,
    authors: commit.authors.nodes.map((a) => a.user?.login ?? a.name),
    sha: commit.abbreviatedOid,
    url: commit.url,
    title: commit.messageHeadline,
    body: commit.messageBody,
    checks_state: commit.statusCheckRollup?.state ?? null,
    verified: commit.signature?.isValid ?? false,
  };
}

// One line for the labels or reviewers someone added together, as on GitHub.
function mergeRepeatedEvents(items) {
  const merged = [];
  for (const item of items) {
    const last = merged.at(-1);
    const list = item.labels ? "labels" : item.reviewers ? "reviewers" : null;
    if (list && last?.type === item.type && last.author === item.author)
      merged[merged.length - 1] = {
        ...last,
        [list]: [...last[list], ...item[list]],
      };
    else merged.push(item);
  }
  return merged;
}

function reviewerName(node) {
  const reviewer = node.requestedReviewer;
  return reviewer?.login ?? reviewer?.combinedSlug ?? "ghost";
}

function summarizeLinked(source) {
  return {
    repo: source.repository.nameWithOwner,
    number: source.number,
    title: source.title,
    state: source.state,
    is_draft: source.isDraft ?? false,
    is_pull: source.isDraft !== undefined,
    url: source.url,
  };
}
