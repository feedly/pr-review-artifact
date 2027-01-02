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
      "One page of a repository's pull requests (20, newest first, the open ones by default), with authors' avatars as data URIs and whether the viewer has read them. With a query, GitHub's own search among all of them, and counts are those of its results. end_cursor is null on the last page.",
    inputSchema: {
      type: "object",
      properties: {
        repo: { type: "string", description: "owner/name" },
        state: {
          type: "string",
          enum: ["open", "closed"],
          description: "closed includes the merged ones",
        },
        query: {
          type: "string",
          description:
            "what to search for, as in GitHub's search box: words, a number, author:login, label:name…",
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

const PULL_FIELDS = `
  number title url state isReadByViewer mergedAt closedAt isDraft createdAt updatedAt additions deletions changedFiles reviewDecision headRefName baseRefName
  author{login avatarUrl(size:64)}
  labels(first:6){nodes{name color}}
  comments{totalCount}
  reviewRequests(first:10){nodes{requestedReviewer{...on User{login} ...on Team{name}}}}
  latestOpinionatedReviews(first:10){nodes{state author{login avatarUrl(size:64)}}}
  commits(last:1){nodes{commit{statusCheckRollup{state contexts(first:100){nodes{
    ...on CheckRun{status conclusion} ...on StatusContext{state}}}}}}}`;

const OPEN_BRANCHES = `pullRequests(states:OPEN,first:${STACK_CANDIDATES_MAX},orderBy:{field:CREATED_AT,direction:DESC})`;

// The states are written into the query because gh passes variables as strings, not as lists of enum values.
const listQuery = (
  states
) => `query($owner:String!,$name:String!,$after:String){
  viewer{login avatarUrl(size:64)}
  repository(owner:$owner,name:$name){
    open: ${OPEN_BRANCHES}{totalCount nodes{number headRefName baseRefName}}
    closed: pullRequests(states:[MERGED,CLOSED]){totalCount}
    pullRequests(states:[${states}],first:${PULLS_PAGE_SIZE},after:$after,orderBy:{field:CREATED_AT,direction:DESC}){pageInfo{hasNextPage endCursor} nodes{
      ${PULL_FIELDS}
    }}
  }
}`;

const SEARCH_QUERY = `query($owner:String!,$name:String!,$shown:String!,$open:String!,$closed:String!,$after:String){
  viewer{login avatarUrl(size:64)}
  repository(owner:$owner,name:$name){open: ${OPEN_BRANCHES}{nodes{number headRefName baseRefName}}}
  open: search(type:ISSUE,query:$open){issueCount}
  closed: search(type:ISSUE,query:$closed){issueCount}
  found: search(type:ISSUE,query:$shown,first:${PULLS_PAGE_SIZE},after:$after){pageInfo{hasNextPage endCursor} nodes{
    ...on PullRequest{repository{nameWithOwner} ${PULL_FIELDS}}
  }}
}`;

function listPullRequests({ query, ...args }) {
  return query?.trim()
    ? searchPullRequests({ ...args, query: query.trim() })
    : listNewestPullRequests(args);
}

export async function searchPullRequests({
  repo,
  state = "open",
  query,
  after,
}) {
  const [owner, name] = parseRepo(repo);
  if (!LIST_STATE2PULL_STATES[state])
    throw new Error(`Unknown state: ${state}`);
  const searches = {
    open: searchText(repo, "open", query),
    closed: searchText(repo, "closed", query),
  };
  const data = await graphql(SEARCH_QUERY, {
    owner,
    name,
    ...searches,
    shown: searches[state],
    ...(after && { after }),
  });
  return {
    query,
    ...(await toPage({
      repo,
      state,
      viewer: data.viewer,
      counts: { open: data.open.issueCount, closed: data.closed.issueCount },
      // A "repo:" in what was typed widens GitHub's search to that repository, which may not be a followed one.
      nodes: data.found.nodes.filter(
        (node) =>
          node.repository?.nameWithOwner.toLowerCase() === repo.toLowerCase()
      ),
      pageInfo: data.found.pageInfo,
      openPulls: data.repository.open.nodes,
    })),
  };
}

// Newest first like GitHub's list, unless the person asks for another order.
function searchText(repo, state, query) {
  const order = /(^|\s)sort:/.test(query) ? "" : " sort:created-desc";
  return `repo:${repo} is:pr is:${state} ${query}${order}`;
}

async function listNewestPullRequests({ repo, state = "open", after }) {
  const [owner, name] = parseRepo(repo);
  const states = LIST_STATE2PULL_STATES[state];
  if (!states) throw new Error(`Unknown state: ${state}`);
  const data = await graphql(listQuery(states), {
    owner,
    name,
    ...(after && { after }),
  });
  const { open, closed, pullRequests } = data.repository;
  return toPage({
    repo,
    state,
    viewer: data.viewer,
    counts: { open: open.totalCount, closed: closed.totalCount },
    nodes: pullRequests.nodes,
    pageInfo: pullRequests.pageInfo,
    openPulls: open.nodes,
  });
}

async function toPage({
  repo,
  state,
  viewer,
  counts,
  nodes,
  pageInfo,
  openPulls,
}) {
  return {
    repo,
    state,
    counts,
    viewer: viewer.login,
    pulls: nodes.map((node) => ({
      ...summarizePull(node),
      stack_position: state === "open" ? stackPosition(node, openPulls) : null,
    })),
    end_cursor: pageInfo.hasNextPage ? pageInfo.endCursor : null,
    avatars: await getAvatars([viewer, ...nodes.flatMap(collectAuthors)]),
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
