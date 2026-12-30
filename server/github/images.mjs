// The images of descriptions and comments, as data URIs, since the page can't load images from GitHub.
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ghBytes, ghJson } from "./client.mjs";
import { followedRepos } from "../local/config.mjs";

const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 15000;

// Pasted images come as links signed for 5 minutes; this address of the same file stays.
const SIGNED_LINK =
  /https:\/\/private-user-images\.githubusercontent\.com\/\d+\/\d+-([0-9a-f-]{36})\.\w+\?jwt=[^"\s]*/g;
const PASTED_FILE =
  /^https:\/\/github\.com\/user-attachments\/assets\/[0-9a-f-]{36}$/;
const REPO_FILE =
  /^https:\/\/(?:github\.com\/([\w-]+\/[\w.-]+)\/(?:blob|raw)|raw\.githubusercontent\.com\/([\w-]+\/[\w.-]+))\/([^/?#]+)\/([^?#]+)/;
// Images of other sites come through GitHub's proxy, camo.
const PUBLIC_FILE = /^https:\/\/[\w-]+\.githubusercontent\.com\//;

const IMAGE_TYPE2START = {
  "image/png": /^\x89PNG/,
  "image/jpeg": /^\xff\xd8\xff/,
  "image/gif": /^GIF8/,
  "image/webp": /^RIFF.{4}WEBP/s,
  "image/avif": /^.{4}ftypavif/s,
  "image/svg+xml": /^\s*(?:<\?xml|<!--|<!DOCTYPE svg|<svg)/i,
};

const UPLOAD_URL = "https://uploads.github.com/user-attachments/assets";
const UPLOAD_TYPES = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/svg+xml",
];

export const withLastingImageLinks = (html) =>
  html?.replace(SIGNED_LINK, "https://github.com/user-attachments/assets/$1");

export async function getImageDataUri(address) {
  // Resolves any "..", so the patterns below see the address really asked for.
  const url = new URL(address).href;
  const bytes = await readImage(url);
  if (bytes.length > IMAGE_MAX_BYTES)
    throw new Error(`Larger than 10 MB: ${url}`);
  const type = imageTypeOf(bytes);
  if (!type) throw new Error(`Not an image: ${url}`);
  return `data:${type};base64,${bytes.toString("base64")}`;
}

function imageTypeOf(bytes) {
  const start = bytes.subarray(0, 300).toString("latin1");
  return Object.keys(IMAGE_TYPE2START).find((type) =>
    IMAGE_TYPE2START[type].test(start)
  );
}

// The address `gh pr comment --attach` uploads to. It takes no one without write access, and nothing deletes an upload.
export async function uploadImage(repo, name, bytes) {
  const type = imageTypeOf(bytes);
  if (!UPLOAD_TYPES.includes(type))
    throw new Error("Only PNG, JPEG, GIF, WebP and SVG images can be uploaded");
  if (bytes.length > IMAGE_MAX_BYTES) throw new Error("Larger than 10 MB");
  const { id } = await ghJson(["api", `repos/${repo}`]);
  const params = new URLSearchParams({
    name: name || "image",
    content_type: type,
    repository_id: id,
  });
  const { url } = await postFile(`${UPLOAD_URL}?${params}`, bytes);
  return url;
}

// From a file, not from stdin: gh only sends the length of a file, and GitHub refuses an upload without one.
async function postFile(address, bytes) {
  const folder = await mkdtemp(join(tmpdir(), "pr-review-image-"));
  const file = join(folder, "image");
  try {
    await writeFile(file, bytes);
    return await ghJson([
      ...["api", "-X", "POST", address, "--input", file],
      ...["-H", "Content-Type: application/octet-stream"],
    ]);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

// The login goes along only to GitHub itself, for pasted files and those of the followed repositories.
function readImage(url) {
  if (PASTED_FILE.test(url)) return ghBytes(["api", url]);
  const [, webRepo, rawRepo, ref, path] = url.match(REPO_FILE) ?? [];
  const repo = webRepo ?? rawRepo;
  if (repo && followedRepos().includes(repo))
    return ghBytes([
      "api",
      "-H",
      "Accept: application/vnd.github.raw",
      `repos/${repo}/contents/${path}?ref=${ref}`,
    ]);
  if (repo)
    return fetchPublic(
      `https://raw.githubusercontent.com/${repo}/${ref}/${path}`
    );
  if (PUBLIC_FILE.test(url)) return fetchPublic(url);
  throw new Error(`Not an image from GitHub: ${url}`);
}

async function fetchPublic(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`${response.status} for ${url}`);
  return Buffer.from(await response.arrayBuffer());
}
