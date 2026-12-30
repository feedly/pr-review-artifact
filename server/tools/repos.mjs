import { ghJson } from "../github/client.mjs";
import { suggestRepos } from "../github/repo-suggestions.mjs";
import {
  GROUP_COLORS,
  parseFileGroups,
  readFileGroups,
} from "../local/file-groups.mjs";
import {
  REPO_PATTERN,
  followedRepos,
  readConfig,
  saveConfig,
} from "../local/config.mjs";

const REPO_LINK_PREFIX = /^(?:https?:\/\/)?(?:www\.)?github\.com\//i;

export const REPO_TOOLS = [
  {
    name: "list_repos",
    description:
      "The repositories this server serves, in the order the page shows them, and how the page groups their files (null for its defaults).",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true },
    handler: async () => ({
      repos: followedRepos(),
      file_groups: readFileGroups(readConfig()),
      can_edit: true,
    }),
  },
  {
    name: "set_repos",
    description:
      "Save the page's settings: the repositories this server serves, in the order the page shows them, or the kinds of files it tells apart, or both. What is left out stays as it is. They are kept in a file on this computer.",
    inputSchema: {
      type: "object",
      properties: {
        repos: {
          type: "array",
          items: { type: "string" },
          description: "owner/name, or a link to the repository on GitHub",
        },
        file_groups: {
          type: "object",
          description:
            "Each file is of the first group with a matching path. The one group without paths takes all the other files: the main code.",
          properties: {
            colors: { type: "boolean", description: "Show the colors" },
            groups: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  color: { type: "string", enum: GROUP_COLORS },
                  fold: {
                    type: "boolean",
                    description: "Start closed in large pull requests",
                  },
                  paths: {
                    type: "array",
                    items: { type: "string" },
                    description:
                      "Names of folders or files at any depth (tests, *.test.*), or paths from the root (docs/api)",
                  },
                },
                required: ["name", "color"],
              },
            },
          },
          required: ["groups"],
        },
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    handler: saveSettings,
  },
  {
    name: "suggest_repos",
    description:
      "The repositories the viewer contributed the most to over the last 12 months, by merged pull requests, then by commits on the default branch.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true },
    handler: suggestRepos,
  },
];

async function saveSettings({ repos, file_groups }) {
  if (!repos && !file_groups) throw new Error("Nothing to save");
  const changes = {
    ...(repos && { repos: await findRepos(repos) }),
    ...(file_groups && { file_groups: parseFileGroups(file_groups) }),
  };
  const config = { ...readConfig(), ...changes };
  saveConfig(config);
  return { repos: config.repos ?? [], file_groups: readFileGroups(config) };
}

async function findRepos(repos) {
  const before = followedRepos();
  const names = await Promise.all(
    repos
      .map(repoName)
      .map((name) => (before.includes(name) ? name : findRepo(name)))
  );
  return [...new Set(names)];
}

function repoName(text) {
  const name = String(text)
    .trim()
    .replace(REPO_LINK_PREFIX, "")
    .split("/")
    .slice(0, 2)
    .join("/")
    .replace(/\.git$/, "");
  if (!REPO_PATTERN.test(name))
    throw new Error(`Write it as owner/name: ${text}`);
  return name;
}

// GitHub's own spelling of the name, which its answers use.
async function findRepo(name) {
  const repo = await ghJson(["api", `repos/${name}`]).catch((error) => {
    throw /HTTP 404/.test(error.message)
      ? new Error(`No repository ${name}, or your gh login can't see it`)
      : error;
  });
  return repo.full_name;
}
