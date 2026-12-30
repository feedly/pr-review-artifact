import { summarizeMessage } from "./messages.mjs";

export function summarizeThread(thread) {
  const [first] = thread.comments.nodes;
  return {
    id: thread.id,
    review_id: first?.pullRequestReview?.id ?? null,
    path: thread.path,
    line: thread.line,
    start_line: thread.startLine,
    original_line: thread.originalLine,
    original_start_line: thread.originalStartLine,
    side: thread.diffSide,
    start_side: thread.startDiffSide,
    on_file: thread.subjectType === "FILE",
    outdated: thread.isOutdated,
    resolved: thread.isResolved,
    resolved_by: thread.resolvedBy?.login ?? null,
    can_reply: thread.viewerCanReply,
    can_resolve: thread.viewerCanResolve || thread.viewerCanUnresolve,
    diff_hunk: first?.diffHunk ?? "",
    comments: thread.comments.nodes.map((node) => ({
      at: node.createdAt,
      ...summarizeMessage(node),
    })),
  };
}
