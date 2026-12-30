// Checks a pull request out in a worktree of the local clone, where Claude Code keeps its own, so that nothing
// changes in the folder the person works in.
import { join } from "node:path";
import { GH_BIN, GIT_BIN, run } from "./processes.mjs";

// The branch, wherever it is already checked out, or else in a new worktree. `is_latest` is false when that folder
// isn't at the pull request's last commit, which is left for the person to sort out.
export async function checkOutPull(clone, pull) {
  const git = (folder, ...args) =>
    run(GIT_BIN, ["-C", folder, "-c", "core.hooksPath=/dev/null", ...args]);
  const pullRef = `refs/remotes/pull/${pull.number}`;
  await fetchPull(git, clone, pull, pullRef);

  const ownPath = join(clone, ".claude", "worktrees", `pr-${pull.number}`);
  const known = await findWorktree(git, clone, pull.branch);
  if (!known) await addWorktree(git, clone, { ...pull, pullRef, ownPath });
  const path = known ?? ownPath;
  // Only this worktree is ours to move, and never over someone's changes.
  if (path === ownPath)
    await git(path, "merge", "--ff-only", pullRef).catch(() => {});
  const head = (await git(path, "rev-parse", "HEAD")).trim();
  return { path, is_latest: head === pull.sha };
}

// With gh's login, since the app may not have the person's SSH keys. The base is what Claude compares the branch with.
const fetchPull = (git, clone, { repo, number, base }, pullRef) =>
  git(
    clone,
    "-c",
    "credential.helper=",
    "-c",
    `credential.helper=!'${GH_BIN}' auth git-credential`,
    "fetch",
    "--no-tags",
    `https://github.com/${repo}.git`,
    `+refs/pull/${number}/head:${pullRef}`,
    `+refs/heads/${base}:refs/remotes/origin/${base}`
  );

async function findWorktree(git, clone, branch) {
  const list = await git(clone, "worktree", "list", "--porcelain");
  const worktree = list
    .split("\n\n")
    .map((block) => block.split("\n"))
    .find(
      (lines) =>
        lines.includes(`branch refs/heads/${branch}`) &&
        !lines.some((line) => line.startsWith("prunable"))
    );
  return worktree?.[0].replace(/^worktree /, "");
}

async function addWorktree(git, clone, { branch, pullRef, ownPath }) {
  const hasBranch = await git(
    clone,
    "show-ref",
    "--verify",
    `refs/heads/${branch}`
  ).then(
    () => true,
    () => false
  );
  await git(
    clone,
    "worktree",
    "add",
    ...(hasBranch ? [ownPath, branch] : ["-b", branch, ownPath, pullRef])
  );
}
