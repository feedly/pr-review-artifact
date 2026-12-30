import { graphql } from "../github/client.mjs";
import { findClaudeChat } from "../local/claude-sessions.mjs";
import { parseRepo } from "../local/config.mjs";

const CHECKED_PULLS = 20;

export const CHANGE_TOOLS = [
  {
    name: "get_latest_changes",
    description:
      "A quick check, to run often: whether a repository's pull requests, or the one named, changed since the last time. Each part has a signature to compare with the previous one, and when it was last updated.",
    inputSchema: {
      type: "object",
      properties: { repo: { type: "string" }, number: { type: "integer" } },
      required: ["repo"],
    },
    annotations: { readOnlyHint: true },
    handler: getLatestChanges,
  },
];

// GitHub leaves the checks and the resolved threads out of updatedAt.
const CHECKS =
  "commits(last:1){nodes{commit{statusCheckRollup{state contexts{totalCount}}}}}";
const PULL_FIELDS = `pullRequest(number:$number){
  updatedAt state headRefOid mergeStateStatus reviewDecision ${CHECKS}
  reviewThreads(first:100){nodes{isResolved comments{totalCount}}}
}`;
const changesQuery = (hasNumber) =>
  `query($owner:String!,$name:String!${hasNumber ? ",$number:Int!" : ""}){
  repository(owner:$owner,name:$name){
    newest: pullRequests(first:1,orderBy:{field:UPDATED_AT,direction:DESC}){totalCount nodes{number updatedAt}}
    open: pullRequests(states:OPEN,first:${CHECKED_PULLS},orderBy:{field:CREATED_AT,direction:DESC}){totalCount nodes{number ${CHECKS}}}
    ${hasNumber ? PULL_FIELDS : ""}
  }
}`;

async function getLatestChanges({ repo, number }) {
  const [owner, name] = parseRepo(repo);
  const [{ repository }, claudeChat] = await Promise.all([
    graphql(changesQuery(!!number), {
      owner,
      name,
      ...(number && { number }),
    }),
    number ? findClaudeChat(repo, number) : null,
  ]);
  const { newest, open, pullRequest } = repository;
  return {
    list: {
      signature: JSON.stringify([newest, open]),
      updated_at: newest.nodes[0]?.updatedAt ?? null,
    },
    pull: pullRequest
      ? {
          signature: JSON.stringify(pullRequest),
          updated_at: pullRequest.updatedAt,
          claude_chat: claudeChat,
        }
      : null,
  };
}
