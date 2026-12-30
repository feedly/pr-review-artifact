// What descriptions, comments and reviews have in common.
import { withLastingImageLinks } from "./images.mjs";

export const ACTOR_FIELDS = "__typename login avatarUrl(size:64)";

export const REACTION_FIELDS =
  "reactionGroups{content viewerHasReacted reactors(first:10){totalCount nodes{...on Actor{login}}}}";

export const MESSAGE_FIELDS =
  "id url body bodyHTML viewerDidAuthor viewerCanUpdate";

export function summarizeMessage(node) {
  return {
    id: node.id,
    author: node.author?.login ?? "ghost",
    is_bot: node.author?.__typename === "Bot",
    url: node.url,
    body: node.body,
    body_html: withLastingImageLinks(node.bodyHTML),
    can_edit: node.viewerDidAuthor && node.viewerCanUpdate,
    can_delete: node.viewerDidAuthor && !!node.viewerCanDelete,
    reactions: summarizeReactions(node),
  };
}

export function summarizeReactions(node) {
  return (node.reactionGroups ?? [])
    .filter((group) => group.reactors.totalCount)
    .map((group) => ({
      content: group.content,
      count: group.reactors.totalCount,
      mine: group.viewerHasReacted,
      who: group.reactors.nodes.map((user) => user.login).filter(Boolean),
    }));
}
