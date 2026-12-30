import { graphql, mutate, rest } from "../github/client.mjs";
import { checkNode } from "../github/nodes.mjs";
import { parseRepo } from "../local/config.mjs";
import { REVERSIBLE_WRITE } from "./annotations.mjs";

export const REVIEW_TOOLS = [
  {
    name: "submit_review",
    description:
      "Submit a review (APPROVE, COMMENT or REQUEST_CHANGES) with optional inline comments.",
    inputSchema: {
      type: "object",
      properties: {
        repo: { type: "string" },
        number: { type: "integer" },
        event: {
          type: "string",
          enum: ["APPROVE", "COMMENT", "REQUEST_CHANGES"],
        },
        body: { type: "string" },
        comments: {
          type: "array",
          description: "A comment without a line is on the whole file.",
          items: {
            type: "object",
            properties: {
              path: { type: "string" },
              line: { type: "integer" },
              side: { type: "string", enum: ["LEFT", "RIGHT"] },
              start_line: { type: "integer" },
              start_side: { type: "string", enum: ["LEFT", "RIGHT"] },
              body: { type: "string" },
            },
            required: ["path", "body"],
          },
        },
      },
      required: ["repo", "number", "event"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    handler: submitReview,
  },
  {
    name: "add_review_comment",
    description:
      "Publish one comment on a line, a range of lines (start_line to line) or, without a line, a whole file of a pull request.",
    inputSchema: {
      type: "object",
      properties: {
        repo: { type: "string" },
        number: { type: "integer" },
        head_sha: {
          type: "string",
          description: "The head commit the line numbers refer to",
        },
        path: { type: "string" },
        line: { type: "integer" },
        side: { type: "string", enum: ["LEFT", "RIGHT"] },
        start_line: { type: "integer" },
        start_side: { type: "string", enum: ["LEFT", "RIGHT"] },
        body: { type: "string" },
      },
      required: ["repo", "number", "head_sha", "path", "body"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    handler: addReviewComment,
  },
  {
    name: "reply_to_thread",
    description: "Reply to a review thread of a pull request.",
    inputSchema: {
      type: "object",
      properties: {
        thread_id: { type: "string", description: "GraphQL node id" },
        body: { type: "string" },
      },
      required: ["thread_id", "body"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    handler: replyToThread,
  },
  {
    name: "set_thread_resolved",
    description: "Resolve or unresolve a review thread of a pull request.",
    inputSchema: {
      type: "object",
      properties: {
        thread_id: { type: "string", description: "GraphQL node id" },
        resolved: { type: "boolean" },
      },
      required: ["thread_id", "resolved"],
    },
    annotations: REVERSIBLE_WRITE,
    handler: setThreadResolved,
  },
];

async function submitReview({ repo, number, event, body = "", comments = [] }) {
  parseRepo(repo);
  if (comments.some((comment) => !comment.line))
    return submitReviewWithFileComments({
      repo,
      number,
      event,
      body,
      comments,
    });
  const review = await rest("POST", `repos/${repo}/pulls/${number}/reviews`, {
    event,
    body,
    comments,
  });
  return { id: review.id, state: review.state, url: review.html_url };
}

// GitHub can't take whole-file comments along with a new review, so this one is built as a draft, then submitted.
// A failure deletes the draft: left behind, it would block the next review.
async function submitReviewWithFileComments({
  repo,
  number,
  event,
  body,
  comments,
}) {
  const [owner, name] = parseRepo(repo);
  const found = await graphql(
    `
      query ($owner: String!, $name: String!, $number: Int!) {
        repository(owner: $owner, name: $name) {
          pullRequest(number: $number) {
            id
          }
        }
      }
    `,
    { owner, name, number }
  );
  const pullRequestId = found.repository.pullRequest.id;
  const created = await mutate(
    "addPullRequestReview",
    "pullRequestReview{id}",
    {
      pullRequestId,
    }
  );
  const pullRequestReviewId = created.pullRequestReview.id;
  try {
    for (const comment of comments)
      await mutate("addPullRequestReviewThread", "thread{id}", {
        pullRequestReviewId,
        ...toThreadInput(comment),
      });
    const submitted = await mutate(
      "submitPullRequestReview",
      "pullRequestReview{id state url}",
      { pullRequestReviewId, event, body }
    );
    return submitted.pullRequestReview;
  } catch (error) {
    await mutate("deletePullRequestReview", "clientMutationId", {
      pullRequestReviewId,
    }).catch(() => {});
    throw error;
  }
}

function toThreadInput(comment) {
  const { path, body, line, side, start_line, start_side } = comment;
  if (!line) return { path, body, subjectType: "FILE" };
  const range = start_line
    ? { startLine: start_line, startSide: start_side }
    : {};
  return { path, body, line, side, ...range };
}

async function addReviewComment({ repo, number, head_sha, body, ...target }) {
  parseRepo(repo);
  const { path, line, side, start_line, start_side } = target;
  const range = start_line ? { start_line, start_side } : {};
  const comment = await rest("POST", `repos/${repo}/pulls/${number}/comments`, {
    commit_id: head_sha,
    path,
    body,
    ...(line ? { line, side, ...range } : { subject_type: "file" }),
  });
  return { id: comment.node_id, url: comment.html_url };
}

async function replyToThread({ thread_id, body }) {
  await checkNode(thread_id);
  const { comment } = await mutate(
    "addPullRequestReviewThreadReply",
    "comment{id url}",
    { pullRequestReviewThreadId: thread_id, body }
  );
  return comment;
}

async function setThreadResolved({ thread_id, resolved }) {
  await checkNode(thread_id);
  await mutate(
    resolved ? "resolveReviewThread" : "unresolveReviewThread",
    "thread{id}",
    { threadId: thread_id }
  );
  return { thread_id, resolved };
}
