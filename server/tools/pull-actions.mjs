import { ghJson, ghText, graphql, mutate, rest } from "../github/client.mjs";
import { MERGE_METHODS } from "../github/merge-methods.mjs";
import { checkNode } from "../github/nodes.mjs";
import { parseRepo } from "../local/config.mjs";
import { REVERSIBLE_WRITE } from "./annotations.mjs";

const UNREAD_PAGES_MAX = 10;
const NOTIFICATIONS_PAGE_SIZE = 50;

export const PULL_ACTION_TOOLS = [
  {
    name: "merge_pull_request",
    description:
      "Merge one of your own pull requests with the given method (squash, merge or rebase); someone else's is refused. Only if its head is still head_sha, the commit the reviewer saw.",
    inputSchema: {
      type: "object",
      properties: {
        repo: { type: "string" },
        number: { type: "integer" },
        method: { type: "string", enum: MERGE_METHODS },
        head_sha: {
          type: "string",
          description:
            "The head commit the page showed; GitHub refuses the merge if it moved.",
        },
      },
      required: ["repo", "number", "method", "head_sha"],
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
    },
    handler: mergePullRequest,
  },
  {
    name: "mark_pull_request_read",
    description:
      "Mark a pull request's notification as read, which clears GitHub's unread mark on it.",
    inputSchema: {
      type: "object",
      properties: { repo: { type: "string" }, number: { type: "integer" } },
      required: ["repo", "number"],
    },
    annotations: REVERSIBLE_WRITE,
    handler: markPullRequestRead,
  },
  {
    name: "set_file_viewed",
    description:
      "Mark a file of a pull request as viewed or not viewed, for the viewer only.",
    inputSchema: {
      type: "object",
      properties: {
        pull_request_id: { type: "string", description: "GraphQL node id" },
        path: { type: "string" },
        viewed: { type: "boolean" },
      },
      required: ["pull_request_id", "path", "viewed"],
    },
    annotations: REVERSIBLE_WRITE,
    handler: setFileViewed,
  },
];

async function mergePullRequest({ repo, number, method, head_sha }) {
  parseRepo(repo);
  if (!MERGE_METHODS.includes(method))
    throw new Error(`Unknown merge method: ${method}`);
  if (!/^[0-9a-f]{40}$/.test(head_sha ?? ""))
    throw new Error("head_sha must be the 40-character head commit");
  await checkOwnPull(repo, number);
  const result = await rest("PUT", `repos/${repo}/pulls/${number}/merge`, {
    merge_method: method,
    sha: head_sha,
  });
  return { merged: result.merged, sha: result.sha, message: result.message };
}

// GitHub lets anyone with write access merge anyone's pull request.
async function checkOwnPull(repo, number) {
  const [owner, name] = parseRepo(repo);
  const data = await graphql(
    "query($owner:String!,$name:String!,$number:Int!){repository(owner:$owner,name:$name){pullRequest(number:$number){viewerDidAuthor}}}",
    { owner, name, number }
  );
  if (!data.repository.pullRequest.viewerDidAuthor)
    throw new Error("Not your pull request: merge it on GitHub.");
}

// GitHub has no call to mark a pull request as read: its unread mark is its notification's, found by walking
// the unread ones, newest first.
async function markPullRequestRead({ repo, number }) {
  parseRepo(repo);
  for (let page = 1; page <= UNREAD_PAGES_MAX; page++) {
    const threads = await ghJson([
      "api",
      `repos/${repo}/notifications?per_page=${NOTIFICATIONS_PAGE_SIZE}&page=${page}`,
    ]);
    const thread = threads.find((candidate) =>
      candidate.subject.url?.endsWith(`/pulls/${number}`)
    );
    if (thread) {
      await ghText([
        "api",
        "-X",
        "PATCH",
        `notifications/threads/${thread.id}`,
      ]);
      return { marked: true, thread_id: thread.id };
    }
    if (threads.length < NOTIFICATIONS_PAGE_SIZE) break;
  }
  return { marked: false, thread_id: null };
}

async function setFileViewed({ pull_request_id, path, viewed }) {
  await checkNode(pull_request_id);
  await mutate(
    viewed ? "markFileAsViewed" : "unmarkFileAsViewed",
    "clientMutationId",
    { pullRequestId: pull_request_id, path }
  );
  return { path, viewed };
}
