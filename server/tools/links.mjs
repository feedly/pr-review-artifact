import { getAvatars } from "../github/avatars.mjs";
import { graphql } from "../github/client.mjs";
import { findClaudeChat } from "../local/claude-sessions.mjs";
import { parseRepo } from "../local/config.mjs";
import { findLinkedPull, readOpenedLink } from "../local/opened-link.mjs";
import { readClipboard } from "../local/processes.mjs";

const OPENED_LINK_WAIT_MS = 25_000;
const OPENED_LINK_CHECK_MS = 300;

export const LINK_TOOLS = [
  {
    name: "get_clipboard_pull_request",
    description:
      "The pull request whose link is in the clipboard, or null when the clipboard holds anything else. Never returns the clipboard's content.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true },
    handler: getClipboardPullRequest,
  },
  {
    name: "wait_for_opened_link",
    description:
      "The pull request whose link was just clicked in another app, as soon as there is one opened after the given time, or null after 25 seconds.",
    inputSchema: {
      type: "object",
      properties: {
        after: {
          type: "number",
          description: "opened_at of the last link already shown",
        },
      },
    },
    annotations: { readOnlyHint: true },
    handler: waitForOpenedLink,
  },
];

const CLIPBOARD_QUERY = `query($owner:String!,$name:String!,$number:Int!){
  repository(owner:$owner,name:$name){pullRequest(number:$number){
    title url state isDraft headRefName baseRefName author{login avatarUrl(size:64)}
  }}
}`;

async function getClipboardPullRequest() {
  const text = await readClipboard();
  const linked = findLinkedPull(text.trim());
  if (!linked) return { pull: null };
  const { repo, number } = linked;
  const [owner, name] = parseRepo(repo);
  const [data, claudeChat] = await Promise.all([
    graphql(CLIPBOARD_QUERY, { owner, name, number }),
    findClaudeChat(repo, number),
  ]);
  const pull = data.repository.pullRequest;
  return {
    pull: {
      repo,
      number,
      title: pull.title,
      url: pull.url,
      head: pull.headRefName,
      base: pull.baseRefName,
      state: pull.state,
      is_draft: pull.isDraft,
      author: pull.author?.login ?? "ghost",
      claude_chat: claudeChat,
    },
    avatars: await getAvatars([pull.author]),
  };
}

async function waitForOpenedLink({ after = 0 }) {
  const deadline = Date.now() + OPENED_LINK_WAIT_MS;
  while (Date.now() < deadline) {
    const pull = readOpenedLink();
    if (pull && pull.opened_at > after) return { pull };
    await new Promise((resolve) => setTimeout(resolve, OPENED_LINK_CHECK_MS));
  }
  return { pull: null };
}
