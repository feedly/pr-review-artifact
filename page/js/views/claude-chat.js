// The way back to the Claude Code chat that wrote the pull request, or that was started from here about it.
import { esc } from "../util.js";
import { currentDetail } from "../state.js";
import { icon } from "./icons.js";

const TITLE_MAX_CHARS = 60;

const PLACE2HTML = {
  files: (tip) =>
    `<button class="tip chat-b" data-ask data-tip="${tip}" aria-label="${tip}">${icon(
      "claude"
    )}</button>`,
  text: (tip) =>
    `<button class="linkish tip chat-l" data-ask data-tip="${tip}" aria-label="${tip}">${icon(
      "claude"
    )}Claude chat</button>`,
};

// Empty without a chat; it can be found later, while the pull request is on screen.
export const claudeChatSlot = (d, place) =>
  `<span class="chat" data-chat-place="${place}">${chatHtml(d, place)}</span>`;

function chatHtml({ claude_chat: chat }, place) {
  if (!chat) return "";
  return PLACE2HTML[place](esc(chatTip(chat)));
}
export const chatTip = ({ title }) =>
  `Go to your Claude chat${title ? `: ${shorten(title)}` : ""}`;

const shorten = (title) =>
  title.length > TITLE_MAX_CHARS
    ? `${title.slice(0, TITLE_MAX_CHARS).trimEnd()}…`
    : title;

export function renderClaudeChat() {
  const d = currentDetail();
  for (const slot of document.querySelectorAll("[data-chat-place]"))
    slot.innerHTML = chatHtml(d, slot.dataset.chatPlace);
}
