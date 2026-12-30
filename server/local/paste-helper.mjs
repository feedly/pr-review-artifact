// Pastes in the Claude app through "PR review paste.app", which install.sh builds from server/paste-helper/.
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { OPEN_BIN, run } from "./processes.mjs";

const PASTE_HELPER =
  process.env.PASTE_HELPER ||
  join(homedir(), ".local/share/github-prs-mcp/PR review paste.app");

// The helper gives up by itself after about 10 seconds.
const HELPER_TIMEOUT_MS = 15_000;

// Whether the clipboard was pasted in the message box of the chat that is opening.
export async function pasteInClaude() {
  if (!existsSync(PASTE_HELPER)) return false;
  const folder = await mkdtemp(join(tmpdir(), "pr-review-paste-"));
  const answerFile = join(folder, "answer");
  try {
    // Through `open`, or macOS would look for the permission on node instead of the helper.
    await run(
      OPEN_BIN,
      [
        ...["-n", "-g", "-W", "--stdout", answerFile],
        ...[PASTE_HELPER, "--args", "paste"],
      ],
      { timeout: HELPER_TIMEOUT_MS }
    );
    return (await readFile(answerFile, "utf8")) === "pasted";
  } catch {
    return false;
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
