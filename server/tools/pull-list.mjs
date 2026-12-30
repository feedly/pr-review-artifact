import { getAvatars } from "../github/avatars.mjs";
import { summarizeChecks } from "../github/checks.mjs";
import { graphql } from "../github/client.mjs";
import { stackPosition } from "../github/stack.mjs";
import { parseRepo } from "../local/config.mjs";

const LIST_STATE2PULL_STATES = { open: "OPEN", closed: "MERGED,CLOSED" };

// GitHub's time grows with the count: on a repository with many checks, 60 come close to its 10-second limit.
const PULLS_PAGE_SIZE = 20;

// Only their branches are read, to place each pull request in its stack.
const STACK_CANDIDATES_MAX = 100;

export const PULL_LIST_TOOLS = [
  {
    name: "list_pull_requests",
    description:
      "One page of a repository's pull requests (20, newest first, the open ones by default), with authors' avatars as data URIs and whether the viewer has read them. end_cursor is null on the last page.",
    inputSchema: {
      type: "object",
      properties: {
        repo: { type: "string", description: "owner/name" },
        state: {
          type: "string",
          enum: ["open", "closed"],
          description: "closed includes the merged ones",
        },
        after: {
          type: "string",
          description: "end_cursor of the page before; none for the newest",
        },
      },
      required: ["repo"],
    },
    annotations: { readOnlyHint: true },
    handler: listPullRequests,
  },
];

// The states are written into the query because gh passes variables as strings, not as lists of enum values.
const listQuery = (
  states
) => `query($owner:String!,$name:String!,$after:String){
  viewer{login avatarUrl(size:64)}
  repository(owner:$owner,name:$name){
    open: pullRequests(states:OPEN,first:${STACK_CANDIDATES_MAX},orderBy:{field:CREATED_AT,direction:DESC}){totalCount nodes{number headRefName baseRefName}}
    closed: pullRequests(states:[MERGED,CLOSED]){totalCount}
    pullRequests(states:[${states}],first:${PULLS_PAGE_SIZE},after:$after,orderBy:{field:CREATED_AT,direction:DESC}){pageInfo{hasNextPage endCursor} nodes{
      number title url state isReadByViewer mergedAt closedAt isDraft createdAt updatedAt additions deletions changedFiles reviewDecision headRefName baseRefName
      author{login avatarUrl(size:64)}
      labels(first:6){nodes{name color}}
      comments{totalCount}
      reviewRequests(first:10){nodes{requestedReviewer{...on User{login} ...on Team{name}}}}
      latestOpinionatedReviews(first:10){nodes{state author{login avatarUrl(size:64)}}}
      commits(last:1){nodes{commit{statusCheckRollup{state contexts(first:100){nodes{
        ...on CheckRun{status conclusion} ...on StatusContext{state}}}}}}}
    }}
  }
}`;

async function listPullRequests({ repo, state = "open", after }) {
  const [owner, name] = parseRepo(repo);
  const states = LIST_STATE2PULL_STATES[state];
  if (!states) throw new Error(`Unknown state: ${state}`);
  const data = await graphql(listQuery(states), {
    owner,
    name,
    ...(after && { after }),
  });
  const { nodes, pageInfo } = data.repository.pullRequests;
  const openPulls = data.repository.open.nodes;
  const pulls = nodes.map((node) => ({
    ...summarizePull(node),
    stack_position: state === "open" ? stackPosition(node, openPulls) : null,
  }));
  const authors = [data.viewer, ...nodes.flatMap(collectAuthors)];
  return {
    repo,
    state,
    counts: {
      open: data.repository.open.totalCount,
      closed: data.repository.closed.totalCount,
    },
    viewer: data.viewer.login,
    pulls,
    end_cursor: pageInfo.hasNextPage ? pageInfo.endCursor : null,
    avatars: await getAvatars(authors),
  };
}

function summarizePull(pull) {
  return {
    number: pull.number,
    title: pull.title,
    url: pull.url,
    is_draft: pull.isDraft,
    state: pull.state,
    is_read: pull.isReadByViewer ?? true,
    created_at: pull.createdAt,
    updated_at: pull.updatedAt,
    merged_at: pull.mergedAt,
    closed_at: pull.closedAt,
    additions: pull.additions,
    deletions: pull.deletions,
    changed_files: pull.changedFiles,
    review_decision: pull.reviewDecision,
    head: pull.headRefName,
    author: pull.author?.login ?? "ghost",
    labels: pull.labels.nodes,
    comments: pull.comments.totalCount,
    requested: pull.reviewRequests.nodes.map(
      (node) => node.requestedReviewer?.login ?? node.requestedReviewer?.name
    ),
    reviews: pull.latestOpinionatedReviews.nodes.map((node) => ({
      state: node.state,
      author: node.author?.login,
    })),
    checks: summarizeChecks(pull.commits.nodes[0]?.commit.statusCheckRollup),
  };
}

function collectAuthors(pull) {
  return [
    pull.author,
    ...pull.latestOpinionatedReviews.nodes.map((node) => node.author),
  ];
}
