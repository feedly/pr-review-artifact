import { ghJson, graphql, graphqlPartial } from "./client.mjs";

const SUGGESTION_CANDIDATES_MAX = 100;
const SUGGESTION_BATCH_SIZE = 20;
const SUGGESTIONS_MAX = 10;
const YEAR_MS = 365 * 24 * 3600 * 1000;

const CONTRIBUTIONS_QUERY = `query{viewer{id login contributionsCollection{
  commitContributionsByRepository(maxRepositories:25){repository{nameWithOwner isArchived}}}}}`;

// GitHub's summary of someone's contributions leaves private repositories out, so they are counted one by one.
export async function suggestRepos() {
  const since = new Date(Date.now() - YEAR_MS).toISOString();
  const [{ viewer }, pushed] = await Promise.all([
    graphql(CONTRIBUTIONS_QUERY, {}),
    ghJson([
      "api",
      `user/repos?sort=pushed&per_page=${SUGGESTION_CANDIDATES_MAX}`,
    ]),
  ]);
  // Those of open source projects the viewer has no role in.
  const contributed =
    viewer.contributionsCollection.commitContributionsByRepository
      .map(({ repository }) => repository)
      .filter(({ isArchived }) => !isArchived)
      .map(({ nameWithOwner }) => nameWithOwner);
  const names = [
    ...new Set([
      ...pushed.filter(({ archived }) => !archived).map((r) => r.full_name),
      ...contributed,
    ]),
  ];
  const batches = [];
  for (let k = 0; k < names.length; k += SUGGESTION_BATCH_SIZE)
    batches.push(names.slice(k, k + SUGGESTION_BATCH_SIZE));
  const counted = await Promise.all(
    batches.map((batch) => countContributions(batch, viewer, since))
  );
  const repos = counted
    .flat()
    .filter(({ merged_pulls, commits }) => merged_pulls || commits)
    .sort(
      (left, right) =>
        right.merged_pulls - left.merged_pulls || right.commits - left.commits
    )
    .slice(0, SUGGESTIONS_MAX);
  return { since, repos };
}

// Merged pull requests come first: a repository that doesn't squash has many more commits for the same work.
async function countContributions(names, viewer, since) {
  const text = JSON.stringify;
  const blocks = names.map((repo, index) => {
    const [owner, name] = repo.split("/");
    const merged = `repo:${repo} is:pr is:merged author:${viewer.login} merged:>=${since}`;
    return `p${index}:search(type:ISSUE,query:${text(merged)}){issueCount}
      r${index}:repository(owner:${text(owner)},name:${text(
      name
    )}){defaultBranchRef{target{...on Commit{
        history(first:0,since:${text(since)},author:{id:${text(
      viewer.id
    )}}){totalCount}}}}}`;
  });
  const data = await graphqlPartial(`query{${blocks.join(" ")}}`);
  return names.map((repo, index) => ({
    repo,
    merged_pulls: data[`p${index}`]?.issueCount ?? 0,
    commits:
      data[`r${index}`]?.defaultBranchRef?.target?.history?.totalCount ?? 0,
  }));
}
