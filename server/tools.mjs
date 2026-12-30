// Every tool: its definition and its handler, together in tools/.
import { REPO_TOOLS } from "./tools/repos.mjs";
import { PULL_LIST_TOOLS } from "./tools/pull-list.mjs";
import { CHANGE_TOOLS } from "./tools/changes.mjs";
import { PULL_DETAIL_TOOLS } from "./tools/pull-detail.mjs";
import { PULL_ACTION_TOOLS } from "./tools/pull-actions.mjs";
import { REVIEW_TOOLS } from "./tools/reviews.mjs";
import { SUGGESTION_TOOLS } from "./tools/suggestions.mjs";
import { COMMENT_TOOLS } from "./tools/comments.mjs";
import { NOTIFICATION_TOOLS } from "./tools/notifications.mjs";
import { CLAUDE_CODE_TOOLS } from "./tools/claude-code.mjs";
import { IMAGE_TOOLS } from "./tools/images.mjs";
import { LINK_TOOLS } from "./tools/links.mjs";

export const TOOLS = [
  ...REPO_TOOLS,
  ...PULL_LIST_TOOLS,
  ...CHANGE_TOOLS,
  ...PULL_DETAIL_TOOLS,
  ...PULL_ACTION_TOOLS,
  ...REVIEW_TOOLS,
  ...SUGGESTION_TOOLS,
  ...COMMENT_TOOLS,
  ...NOTIFICATION_TOOLS,
  ...CLAUDE_CODE_TOOLS,
  ...IMAGE_TOOLS,
  ...LINK_TOOLS,
];
