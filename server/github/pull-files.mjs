import { ghJson, graphql } from "./client.mjs";

const PATCH_BUDGET_CHARS = 600_000;
const FILE_PATCH_MAX_CHARS = 120_000;
export const FILES_PAGE_SIZE = 100;

const FILES_QUERY = `query($id:ID!,$after:String!){node(id:$id){...on PullRequest{
  files(first:${FILES_PAGE_SIZE},after:$after){pageInfo{hasNextPage endCursor} nodes{path viewerViewedState}}
}}}`;

export async function getPullFiles(repo, number) {
  const pages = await ghJson([
    "api",
    `repos/${repo}/pulls/${number}/files?per_page=100`,
    "--paginate",
    "--slurp",
  ]);
  return pages.flat().map((file) => ({
    path: file.filename,
    previous_path: file.previous_filename ?? null,
    status: file.status,
    additions: file.additions,
    deletions: file.deletions,
    patch: file.patch ?? null,
  }));
}

export function limitPatches(files) {
  let budget = PATCH_BUDGET_CHARS;
  return files.map((file) => {
    const length = file.patch?.length ?? 0;
    if (length > FILE_PATCH_MAX_CHARS || length > budget)
      return { ...file, patch: null, patch_omitted: length > 0 };
    budget -= length;
    return file;
  });
}

// A pull request over FILES_PAGE_SIZE files needs more pages: the detail query only carries the first one.
export async function getViewedStates(pull) {
  const nodes = [...pull.files.nodes];
  let { pageInfo } = pull.files;
  while (pageInfo.hasNextPage) {
    const data = await graphql(FILES_QUERY, {
      id: pull.id,
      after: pageInfo.endCursor,
    });
    nodes.push(...data.node.files.nodes);
    pageInfo = data.node.files.pageInfo;
  }
  return new Map(nodes.map((node) => [node.path, node.viewerViewedState]));
}
