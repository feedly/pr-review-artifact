// Pull request links clicked in other apps: `server.mjs open-link` keeps them, the page reads them.
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { followedRepos, readConfig, readConfigOrEmpty } from "./config.mjs";
import { CACHE_DIR, writeInPlace } from "./files.mjs";
import { OPEN_BIN, run } from "./processes.mjs";

// The last pull request link clicked in another app, kept for the page: a link to an artifact can't say what to show.
const OPENED_LINK_FILE = join(CACHE_DIR, "opened-link.json");

const OPENED_LINK_TTL_MS = 2 * 60 * 1000;
const CLAUDE_ARTIFACT_URL = "claude://claude.ai/artifact";
const ARTIFACT_ID_PATTERN = /^[\w-]+$/;
const DEFAULT_BROWSER = "com.apple.Safari";

const PULL_URL_PATTERN =
  /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)(?:[/?#]\S*)?$/;

// The page shows these; a pull request's checks or one of its commits stay in the browser.
const PAGE_LINK_PATTERN =
  /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+(?:\/(?:files|changes))?\/?(?:[?#]\S*)?$/;

// Run by the link helper with each link the router gives it: whatever the page can't show goes to the browser.
export async function openLink(url) {
  if (!/^https?:\/\//.test(url)) throw new Error(`Not a web link: ${url}`);
  const opened = await openInPage(url).catch(() => false);
  if (opened) return;
  // By name, never the default browser: that is the router, which would send the link back here.
  const { browser = DEFAULT_BROWSER } = readConfigOrEmpty();
  await run(OPEN_BIN, ["-b", browser, url]);
}

async function openInPage(url) {
  const { artifact } = readConfig();
  const pull = PAGE_LINK_PATTERN.test(url) ? findLinkedPull(url) : null;
  if (!pull || !ARTIFACT_ID_PATTERN.test(artifact ?? "")) return false;
  mkdirSync(CACHE_DIR, { recursive: true });
  writeInPlace(
    OPENED_LINK_FILE,
    JSON.stringify({ ...pull, opened_at: Date.now() })
  );
  await run(OPEN_BIN, [`${CLAUDE_ARTIFACT_URL}/${artifact}`]);
  return true;
}

export function readOpenedLink() {
  try {
    const pull = JSON.parse(readFileSync(OPENED_LINK_FILE, "utf8"));
    return Date.now() - pull.opened_at < OPENED_LINK_TTL_MS ? pull : null;
  } catch {
    return null;
  }
}

export function findLinkedPull(url) {
  const match = url.match(PULL_URL_PATTERN);
  const repo =
    match &&
    followedRepos().find(
      (followed) => followed.toLowerCase() === match[1].toLowerCase()
    );
  return repo ? { repo, number: Number(match[2]) } : null;
}
