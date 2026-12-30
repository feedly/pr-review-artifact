import { parseRepo } from "../local/config.mjs";
import { graphql } from "./client.mjs";

// Node ids name no repository, so the one they belong to is looked up before writing to them.
export async function checkNode(id) {
  const inRepository = [
    "PullRequest",
    "IssueComment",
    "PullRequestReview",
    "PullRequestReviewComment",
    "PullRequestReviewThread",
  ].map((type) => `...on ${type}{repository{nameWithOwner}}`);
  const data = await graphql(
    `query($id:ID!){node(id:$id){${inRepository.join(" ")}}}`,
    { id }
  );
  parseRepo(data.node?.repository?.nameWithOwner);
}
