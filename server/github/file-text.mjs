import { ghText } from "./client.mjs";

const FILE_MAX_CHARS = 3_000_000;

export async function getFileText(repo, path, sha) {
  const urlPath = path.split("/").map(encodeURIComponent).join("/");
  const text = await ghText([
    "api",
    `repos/${repo}/contents/${urlPath}?ref=${encodeURIComponent(sha)}`,
    "-H",
    "Accept: application/vnd.github.raw+json",
  ]);
  if (text.length > FILE_MAX_CHARS)
    throw new Error("this file is too large to show here.");
  return text;
}
