// The repositories the person follows, and their settings.
import { mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { writeInPlace } from "./files.mjs";

// The repositories the page shows, as {"repos": ["owner/name"]}. Read at each call: the page and people edit it.
const CONFIG_FILE =
  process.env.GITHUB_PRS_CONFIG ||
  join(homedir(), ".config", "github-prs-mcp", "config.json");

export const REPO_PATTERN = /^[\w-]+\/(?!\.{1,2}$)[\w.-]+$/;

export function followedRepos() {
  const { repos = [] } = readConfig();
  if (!Array.isArray(repos) || !repos.every((repo) => REPO_PATTERN.test(repo)))
    throw new Error(`"repos" isn't a list of "owner/name" in ${CONFIG_FILE}`);
  return repos;
}

export function readConfig() {
  let text;
  try {
    text = readFileSync(CONFIG_FILE, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw error;
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Not valid JSON: ${CONFIG_FILE}`);
  }
}

// A broken config must not lose the link.
export function readConfigOrEmpty() {
  try {
    return readConfig();
  } catch {
    return {};
  }
}

export function saveConfig(config) {
  mkdirSync(dirname(CONFIG_FILE), { recursive: true });
  writeInPlace(CONFIG_FILE, JSON.stringify(config, null, 2) + "\n");
}

export function parseRepo(repo) {
  if (!followedRepos().includes(repo))
    throw new Error(`Not one of your repositories: ${repo}`);
  return repo.split("/");
}
