import { ghText, graphql, mutate, rest } from "../github/client.mjs";
import { withLastingImageLinks } from "../github/images.mjs";
import { checkNode } from "../github/nodes.mjs";
import { parseRepo } from "../local/config.mjs";
import { REVERSIBLE_WRITE } from "./annotations.mjs";

const REACTIONS = [
  "THUMBS_UP",
  "THUMBS_DOWN",
  "LAUGH",
  "HOORAY",
  "CONFUSED",
  "HEART",
  "ROCKET",
  "EYES",
];

const COMMENT_TYPE2UPDATE = {
  PullRequest: ["updatePullRequest", "pullRequestId", "pullRequest"],
  IssueComment: ["updateIssueComment", "id", "issueComment"],
  PullRequestReview: [
    "updatePullRequestReview",
    "pullRequestReviewId",
    "pullRequestReview",
  ],
  PullRequestReviewComment: [
    "updatePullRequestReviewComment",
    "pullRequestReviewCommentId",
    "pullRequestReviewComment",
  ],
};

const COMMENT_TYPE2DELETE = {
  IssueComment: "deleteIssueComment",
  PullRequestReviewComment: "deletePullRequestReviewComment",
};

export const COMMENT_TOOLS = [
  {
    name: "add_comment",
    description: "Add a conversation comment to a pull request.",
    inputSchema: {
      type: "object",
      properties: {
        repo: { type: "string" },
        number: { type: "integer" },
        body: { type: "string" },
      },
      required: ["repo", "number", "body"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    handler: addComment,
  },
  {
    name: "update_comment",
    description:
      "Change the text of one of the viewer's own comments: a pull request's description, a comment, a review or a comment on the code. Someone else's is refused, and so is a text that changed since previous_body.",
    inputSchema: {
      type: "object",
      properties: {
        comment_id: { type: "string", description: "GraphQL node id" },
        body: { type: "string" },
        previous_body: {
          type: "string",
          description: "The text the edit started from",
        },
      },
      required: ["comment_id", "body", "previous_body"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    handler: updateComment,
  },
  {
    name: "delete_comment",
    description:
      "Delete one of the viewer's own comments, on a pull request or on its code. This can't be undone. Someone else's is refused.",
    inputSchema: {
      type: "object",
      properties: {
        comment_id: { type: "string", description: "GraphQL node id" },
      },
      required: ["comment_id"],
    },
    annotations: { readOnlyHint: false, destructiveHint: true },
    handler: deleteComment,
  },
  {
    name: "set_reaction",
    description:
      "Add or remove the viewer's reaction on a pull request's description, a comment or a review.",
    inputSchema: {
      type: "object",
      properties: {
        subject_id: { type: "string", description: "GraphQL node id" },
        content: { type: "string", enum: REACTIONS },
        reacted: { type: "boolean" },
      },
      required: ["subject_id", "content", "reacted"],
    },
    annotations: REVERSIBLE_WRITE,
    handler: setReaction,
  },
  {
    name: "render_markdown",
    description:
      "GitHub's HTML for a Markdown text, as it would show in the repository.",
    inputSchema: {
      type: "object",
      properties: { repo: { type: "string" }, text: { type: "string" } },
      required: ["repo", "text"],
    },
    annotations: { readOnlyHint: true },
    handler: renderMarkdown,
  },
];

async function addComment({ repo, number, body }) {
  parseRepo(repo);
  const comment = await rest(
    "POST",
    `repos/${repo}/issues/${number}/comments`,
    { body }
  );
  return { id: comment.id, url: comment.html_url };
}

async function updateComment({ comment_id, body, previous_body }) {
  const comment = await getOwnComment(comment_id);
  if (comment.body !== previous_body)
    throw new Error(
      "this text changed on GitHub since you opened it. Copy yours, refresh, and edit again."
    );
  const [mutation, idName, updated] = COMMENT_TYPE2UPDATE[comment.__typename];
  const result = await mutate(mutation, `${updated}{body bodyHTML}`, {
    [idName]: comment_id,
    body,
  });
  return {
    body: result[updated].body,
    body_html: withLastingImageLinks(result[updated].bodyHTML),
  };
}

async function deleteComment({ comment_id }) {
  const comment = await getOwnComment(comment_id);
  const mutation = COMMENT_TYPE2DELETE[comment.__typename];
  if (!mutation) throw new Error("only comments can be deleted.");
  await mutate(mutation, "clientMutationId", { id: comment_id });
  return { comment_id, deleted: true };
}

// GitHub lets people with write access change anyone's comment; this server doesn't.
async function getOwnComment(id) {
  const types = Object.keys(COMMENT_TYPE2UPDATE).map(
    (type) => `...on ${type}{body viewerDidAuthor repository{nameWithOwner}}`
  );
  const { node } = await graphql(
    `query($id:ID!){node(id:$id){__typename ${types.join(" ")}}}`,
    { id }
  );
  parseRepo(node?.repository?.nameWithOwner);
  if (!node.viewerDidAuthor)
    throw new Error("you can only change your own comments.");
  return node;
}

async function setReaction({ subject_id, content, reacted }) {
  if (!REACTIONS.includes(content))
    throw new Error(`Unknown reaction: ${content}`);
  await checkNode(subject_id);
  await mutate(
    reacted ? "addReaction" : "removeReaction",
    "reaction{content}",
    { subjectId: subject_id, content }
  );
  return { subject_id, content, reacted };
}

async function renderMarkdown({ repo, text }) {
  parseRepo(repo);
  const html = await ghText(
    ["api", "-X", "POST", "markdown", "--input", "-"],
    JSON.stringify({ text, mode: "gfm", context: repo })
  );
  return { html: withLastingImageLinks(html) };
}
