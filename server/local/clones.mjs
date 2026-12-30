import { homedir } from "node:os";
import { join } from "node:path";
import { GIT_BIN, run } from "./processes.mjs";

const CLONE_ROOTS = (
  process.env.CLONE_ROOTS ||
  ["work", "code", "src", "dev", "git", "Projects"]
    .map((dir) => join(homedir(), dir))
    .join(":")
)
  .split(":")
  .filter(Boolean);

export async function findClone(repo) {
  const name = repo.split("/")[1];
  for (const root of CLONE_ROOTS) {
    const folder = join(root, name);
    const origin = await run(GIT_BIN, [
      "-C",
      folder,
      "remote",
      "get-url",
      "origin",
    ]).catch(() => "");
    const remote = origin
      .trim()
      .replace(/\.git$/, "")
      .toLowerCase();
    if (
      [`/${repo}`, `:${repo}`].some((suffix) =>
        remote.endsWith(suffix.toLowerCase())
      )
    )
      return folder;
  }
  return null;
}
