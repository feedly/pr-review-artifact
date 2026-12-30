// What the pull requests and issues behind the notifications look like now.
import { parseRepo } from "../local/config.mjs";
import { graphqlPartial } from "./client.mjs";

const PARTICIPANTS_MAX = 8;
const LATEST_TEXT_MAX_CHARS = 160;
const NEW_ACTIVITY_MAX = 50;

export const subjectKey = (thread) => `${thread.repo}#${thread.number}`;

// One GraphQL call for every pull request and issue in the inbox; a deleted one only loses its own details.
export async function getSubjects(threads) {
  const withNumber = threads.filter(
    (thread) => thread.number && ["PullRequest", "Issue"].includes(thread.type)
  );
  if (!withNumber.length) return { viewer: null, subjects: new Map() };
  const repo2threads = groupBy(withNumber, (thread) => thread.repo);
  const blocks = [...repo2threads].map(([repo, repoThreads], index) => {
    const [owner, name] = parseRepo(repo);
    const items = repoThreads.map(
      (thread) =>
        `n${thread.id}: issueOrPullRequest(number:${
          thread.number
        }){${subjectFields(thread)}}`
    );
    return `r${index}: repository(owner:${JSON.stringify(
      owner
    )},name:${JSON.stringify(name)}){${items.join(" ")}}`;
  });
  const data = await graphqlPartial(
    `query{viewer{login avatarUrl(size:64)} ${blocks.join(" ")}}`
  );
  const subjects = new Map();
  [...repo2threads].forEach(([, repoThreads], index) => {
    for (const thread of repoThreads) {
      const node = data[`r${index}`]?.[`n${thread.id}`];
      if (node)
        subjects.set(
          subjectKey(thread),
          summarizeSubject(node, data.viewer.login)
        );
    }
  });
  return { viewer: data.viewer, subjects };
}

function subjectFields(thread) {
  const common = `state author{login avatarUrl(size:64)} participants(first:${PARTICIPANTS_MAX}){nodes{login avatarUrl(size:64)}}`;
  const pullTypes = "[ISSUE_COMMENT,PULL_REQUEST_REVIEW]";
  const pullLatest =
    "...on IssueComment{author{login} bodyText createdAt} ...on PullRequestReview{author{login} state bodyText submittedAt}";
  const pullAuthors =
    "...on IssueComment{author{login}} ...on PullRequestReview{author{login}}";
  const issueLatest = "...on IssueComment{author{login} bodyText createdAt}";
  const issueAuthors = "...on IssueComment{author{login}}";
  return `...on PullRequest{${common} isDraft additions deletions changedFiles ${activityFields(
    thread,
    pullTypes,
    pullLatest,
    pullAuthors
  )}}
    ...on Issue{${common} ${activityFields(
    thread,
    "[ISSUE_COMMENT]",
    issueLatest,
    issueAuthors
  )}}`;
}

// GitHub's totalCount ignores `since`, so the new items are fetched and counted.
function activityFields(thread, itemTypes, latestFields, authorFields) {
  const latest = `latest: timelineItems(last:1,itemTypes:${itemTypes}){nodes{${latestFields}}}`;
  if (!thread.unread) return latest;
  return `${latest} fresh: timelineItems(first:${NEW_ACTIVITY_MAX},${sinceArgument(
    thread
  )}itemTypes:${itemTypes}){nodes{${authorFields}}}`;
}

// An unread thread never read before counts all of its activity as new.
function sinceArgument(thread) {
  const date = new Date(thread.last_read_at ?? NaN);
  return Number.isNaN(date.getTime())
    ? ""
    : `since:${JSON.stringify(date.toISOString())},`;
}

function summarizeSubject(node, viewer) {
  const latest = node.latest?.nodes?.[0];
  return {
    state: node.state,
    is_draft: node.isDraft ?? false,
    additions: node.additions ?? null,
    deletions: node.deletions ?? null,
    changed_files: node.changedFiles ?? null,
    author: node.author?.login ?? "ghost",
    participants: node.participants.nodes.map((user) => user.login),
    new_activity: node.fresh
      ? node.fresh.nodes.filter((item) => item.author?.login !== viewer).length
      : null,
    latest: latest
      ? {
          author: latest.author?.login ?? "ghost",
          kind: latest.state ? "review" : "comment",
          state: latest.state ?? null,
          text: latest.bodyText
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, LATEST_TEXT_MAX_CHARS),
          at: latest.createdAt ?? latest.submittedAt,
        }
      : null,
    authorUser: node.author,
    participantUsers: node.participants.nodes,
  };
}

function groupBy(items, keyOf) {
  const key2items = new Map();
  for (const item of items)
    key2items.set(keyOf(item), [...(key2items.get(keyOf(item)) ?? []), item]);
  return key2items;
}
