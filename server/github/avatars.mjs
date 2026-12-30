// Avatars as data URIs, since the page can't load images from GitHub.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CACHE_DIR } from "../local/files.mjs";

const AVATAR_FILE = join(CACHE_DIR, "avatars.json");
const AVATAR_TTL_MS = 7 * 24 * 3600 * 1000;

export async function getAvatars(users) {
  const login2url = new Map(
    users
      .filter((user) => user?.login)
      .map((user) => [user.login, user.avatarUrl])
  );
  const cache = readAvatarCache();
  const now = Date.now();
  const missing = [...login2url].filter(
    ([login]) => !(cache[login] && now - cache[login].at < AVATAR_TTL_MS)
  );
  const fetched = await Promise.all(
    missing.map(([login, url]) => fetchDataUri(url).then((uri) => [login, uri]))
  );
  for (const [login, uri] of fetched) if (uri) cache[login] = { uri, at: now };
  if (fetched.length) writeAvatarCache(cache);
  return Object.fromEntries(
    [...login2url.keys()]
      .filter((login) => cache[login])
      .map((login) => [login, cache[login].uri])
  );
}

async function fetchDataUri(url) {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const type = response.headers.get("content-type") || "image/png";
    const bytes = Buffer.from(await response.arrayBuffer());
    return `data:${type};base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

function readAvatarCache() {
  try {
    return JSON.parse(readFileSync(AVATAR_FILE, "utf8"));
  } catch {
    return {};
  }
}

function writeAvatarCache(cache) {
  mkdirSync(CACHE_DIR, { recursive: true });
  writeFileSync(AVATAR_FILE, JSON.stringify(cache));
}
