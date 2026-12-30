import { ghJson, graphql, mutate } from "../github/client.mjs";
import { hasSuggestion, withSuggestion } from "../github/suggestions.mjs";
import { parseRepo } from "../local/config.mjs";

const REGULAR_FILE_MODE = 0o100644;
const LINES = { type: "array", items: { type: "string" } };

export const SUGGESTION_TOOLS = [
  {
    name: "apply_suggestion",
    description:
      "Commit a change suggested in a review comment to the pull request's branch, then resolve its thread. Refused if the branch moved since head_sha, or if the lines or the suggestion aren't the ones shown.",
    inputSchema: {
      type: "object",
      properties: {
        thread_id: { type: "string", description: "GraphQL node id" },
        comment_id: { type: "string", description: "GraphQL node id" },
        original: { ...LINES, description: "The lines shown as replaced" },
        suggested: { ...LINES, description: "The lines shown in their place" },
        head_sha: {
          type: "string",
          description: "The head commit the page showed",
        },
        title: { type: "string", description: "First line of the commit" },
        description: { type: "string" },
      },
      required: [
        "thread_id",
        "comment_id",
        "original",
        "suggested",
        "head_sha",
        "title",
      ],
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
    },
    handler: applySuggestion,
  },
];

const THREAD_QUERY = `query($id:ID!){node(id:$id){...on PullRequestReviewThread{
  path line startLine diffSide startDiffSide isOutdated
  repository{nameWithOwner}
  pullRequest{state isCrossRepository headRefName headRefOid}
  comments(first:100){nodes{id body viewerDidAuthor author{__typename login ...on User{databaseId name}}}}
}}}`;

async function applySuggestion({
  thread_id,
  comment_id,
  original,
  suggested,
  head_sha,
  title,
  description = "",
}) {
  if (!title.trim()) throw new Error("the commit needs a title.");
  const { node: thread } = await graphql(THREAD_QUERY, { id: thread_id });
  const repo = thread?.repository?.nameWithOwner;
  parseRepo(repo);
  const comment = thread.comments.nodes.find(({ id }) => id === comment_id);
  checkApplicable(thread, head_sha);
  if (!comment || !hasSuggestion(comment.body, suggested))
    throw new Error("this suggestion changed on GitHub. Refresh the page.");
  const text = await readFile(repo, thread.path, head_sha);
  const changed = withSuggestion(text, {
    start: thread.startLine ?? thread.line,
    end: thread.line,
    original,
    suggested,
  });
  const { commit } = await mutate(
    "createCommitOnBranch",
    "commit{oid abbreviatedOid url}",
    {
      branch: {
        repositoryNameWithOwner: repo,
        branchName: thread.pullRequest.headRefName,
      },
      // GitHub refuses the commit if someone pushed since.
      expectedHeadOid: head_sha,
      message: {
        headline: title.trim(),
        body: [description.trim(), coAuthor(comment)]
          .filter(Boolean)
          .join("\n\n"),
      },
      fileChanges: {
        additions: [
          {
            path: thread.path,
            contents: Buffer.from(changed).toString("base64"),
          },
        ],
      },
    }
  );
  return {
    sha: commit.oid,
    short_sha: commit.abbreviatedOid,
    url: commit.url,
    resolved: await resolveThread(thread_id),
  };
}

function checkApplicable(thread, headSha) {
  const pull = thread.pullRequest;
  if (pull.state !== "OPEN") throw new Error("the pull request isn't open.");
  if (pull.isCrossRepository)
    throw new Error("its branch is in a fork: apply it on GitHub.");
  if (pull.headRefOid !== headSha)
    throw new Error("someone pushed since. Refresh the page.");
  if (thread.isOutdated || !thread.line)
    throw new Error("the lines have changed since the suggestion.");
  if ([thread.diffSide, thread.startDiffSide].includes("LEFT"))
    throw new Error("it is about deleted lines.");
}

// A commit made through the API can't say a file's mode or keep an unknown encoding, so the others are refused.
async function readFile(repo, path, sha) {
  const [owner, name] = parseRepo(repo);
  const urlPath = path.split("/").map(encodeURIComponent).join("/");
  const [{ repository }, file] = await Promise.all([
    graphql(
      "query($owner:String!,$name:String!,$sha:GitObjectID!,$path:String!){repository(owner:$owner,name:$name){object(oid:$sha){...on Commit{file(path:$path){mode}}}}}",
      { owner, name, sha, path }
    ),
    ghJson(["api", `repos/${repo}/contents/${urlPath}?ref=${sha}`]),
  ]);
  if (
    repository.object?.file?.mode !== REGULAR_FILE_MODE ||
    file.encoding !== "base64"
  )
    throw new Error("this file can't be changed from here: use GitHub.");
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
    Buffer.from(file.content, "base64")
  );
}

// As GitHub does, the person who made the suggestion shares the commit.
function coAuthor({ viewerDidAuthor, author }) {
  if (viewerDidAuthor || author?.__typename !== "User") return "";
  const { name, login, databaseId } = author;
  return `Co-authored-by: ${
    name || login
  } <${databaseId}+${login}@users.noreply.github.com>`;
}

// The commit is already made: failing here must not look like a failed commit.
async function resolveThread(threadId) {
  try {
    await mutate("resolveReviewThread", "clientMutationId", { threadId });
    return true;
  } catch {
    return false;
  }
}
