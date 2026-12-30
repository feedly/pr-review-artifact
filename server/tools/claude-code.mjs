import { ghJson } from "../github/client.mjs";
import { findClaudeSession } from "../local/claude-sessions.mjs";
import { findClone } from "../local/clones.mjs";
import { parseRepo } from "../local/config.mjs";
import { checkOutPull } from "../local/pull-checkout.mjs";
import { pasteInClaude } from "../local/paste-helper.mjs";
import { OPEN_BIN, copyToClipboard, run } from "../local/processes.mjs";

const OSASCRIPT_BIN = "/usr/bin/osascript";
const CLAUDE_NEW_SESSION_URL = "claude://code/new";
const CLAUDE_CONTINUE_URL = "claude://code/continue";
const CLAUDE_PROMPT_MAX_CHARS = 12_000;

export const CLAUDE_CODE_TOOLS = [
  {
    name: "open_claude_code",
    description:
      "Open Claude Code in the desktop app about a pull request. The latest session started from this page for that pull request is reopened, with follow_up pasted in its message box when the paste helper is allowed to, and copied to the clipboard in any case; it is never sent. With none, or without a number, a new session opens in the local clone of the repository when one is found, with the prompt filled in, not sent. With check_out, the pull request is first checked out in a worktree of that clone, and the prompt says where.",
    inputSchema: {
      type: "object",
      properties: {
        repo: { type: "string", description: "owner/name" },
        number: { type: "integer" },
        prompt: { type: "string", description: "What a new session is asked" },
        follow_up: {
          type: "string",
          description: "What to ask in a session that already exists",
        },
        check_out: { type: "boolean" },
      },
      required: ["repo", "prompt"],
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      openWorldHint: false,
    },
    handler: openClaudeCode,
  },
];

// A sandboxed artifact page can't follow a claude:// link itself, so the server hands it to macOS.
async function openClaudeCode({ repo, number, prompt, follow_up, check_out }) {
  parseRepo(repo);
  if (typeof prompt !== "string" || !prompt.trim())
    throw new Error("Empty prompt");
  const session = number ? await findClaudeSession(repo, number) : null;
  if (session) return continueClaudeSession(session, follow_up);
  const folder = await findClone(repo);
  const checkout =
    check_out && number && folder
      ? await describeCheckout(repo, number, folder)
      : "";
  const params = new URLSearchParams({
    q: prompt.slice(0, CLAUDE_PROMPT_MAX_CHARS - checkout.length) + checkout,
  });
  if (folder) params.set("folder", folder);
  await run(OPEN_BIN, [`${CLAUDE_NEW_SESSION_URL}?${params}`]);
  return { folder };
}

// Tells the session where the branch is. Opening it matters more than the checkout: when that fails, Claude does it.
async function describeCheckout(repo, number, folder) {
  try {
    const { head, base } = await ghJson([
      "api",
      `repos/${repo}/pulls/${number}`,
    ]);
    const { path, is_latest } = await checkOutPull(folder, {
      repo,
      number,
      branch: head.repo?.full_name === repo ? head.ref : `pr-${number}`,
      sha: head.sha,
      base: base.ref,
    });
    const place =
      path === folder
        ? "Its branch is already checked out in this folder."
        : `It is checked out in the worktree ${path}: before anything else, move this session there with EnterWorktree (path).`;
    return `\n\n${place}${
      is_latest ? "" : " That folder isn't at its latest commit: tell me."
    }`;
  } catch {
    return "\n\nBefore anything else, check its branch out in a worktree and move this session there with EnterWorktree.";
  }
}

// The app's link to an existing session takes no prompt, so the follow-up goes through the clipboard, and the helper pastes it.
async function continueClaudeSession(session, followUp) {
  const hasFollowUp = typeof followUp === "string" && !!followUp.trim();
  if (hasFollowUp)
    await copyToClipboard(followUp.slice(0, CLAUDE_PROMPT_MAX_CHARS));
  const params = new URLSearchParams({ session: session.sessionId });
  await run(OPEN_BIN, [`${CLAUDE_CONTINUE_URL}?${params}`]);
  const isPasted = hasFollowUp && (await pasteInClaude());
  if (hasFollowUp && !isPasted) await notifyToPaste(session.title);
  return {
    session: { title: session.title ?? null },
    copied: hasFollowUp,
    pasted: isPasted,
  };
}

// The page is no longer on screen once the session opens, so the reminder to paste is a macOS notification.
async function notifyToPaste(sessionTitle) {
  await run(OSASCRIPT_BIN, [
    "-e",
    "on run argv",
    "-e",
    "display notification (item 1 of argv) with title (item 2 of argv)",
    "-e",
    "end run",
    "Your message is copied: paste it in the message box.",
    `Press ⌘V in ${sessionTitle ? `“${sessionTitle}”` : "your session"}`,
  ]).catch(() => {});
}
