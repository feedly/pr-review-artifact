import { getAvatars } from "../github/avatars.mjs";
import { summarizeChecks } from "../github/checks.mjs";
import { graphql } from "../github/client.mjs";
import { getFileText } from "../github/file-text.mjs";
import { withLastingImageLinks } from "../github/images.mjs";
import { allowedMergeMethods } from "../github/merge-methods.mjs";
import {
  ACTOR_FIELDS,
  MESSAGE_FIELDS,
  REACTION_FIELDS,
  summarizeReactions,
} from "../github/messages.mjs";
import {
  FILES_PAGE_SIZE,
  getPullFiles,
  getViewedStates,
  limitPatches,
} from "../github/pull-files.mjs";
import { summarizeThread } from "../github/review-threads.mjs";
import { STACK_QUERY, buildStack } from "../github/stack.mjs";
import {
  EVENT_FRAGMENTS,
  TIMELINE_ITEM_TYPES,
  buildTimeline,
  timelineUsers,
} from "../github/timeline.mjs";
import { findClaudeChat } from "../local/claude-sessions.mjs";
import { parseRepo } from "../local/config.mjs";

const WRITE_PERMISSIONS = ["ADMIN", "MAINTAIN", "WRITE"];
const TIMELINE_MAX = 100;

export const PULL_DETAIL_TOOLS = [
  {
    name: "get_pull_request",
    description:
      "One pull request: description, timeline (comments, reviews, commits and events), review threads, reactions, and file diffs with their viewed state. With file and head_sha, only the whole text of that file at that commit, as file_text.",
    inputSchema: {
      type: "object",
      properties: {
        repo: { type: "string" },
        number: { type: "integer" },
        file: { type: "string", description: "Path of a file" },
        head_sha: { type: "string" },
      },
      required: ["repo", "number"],
    },
    annotations: { readOnlyHint: true },
    handler: getPullRequest,
  },
];

const DETAIL_QUERY = `query($owner:String!,$name:String!,$number:Int!){
  viewer{login avatarUrl(size:64)}
  repository(owner:$owner,name:$name){
    squashMergeAllowed mergeCommitAllowed rebaseMergeAllowed viewerPermission
    pullRequest(number:$number){
    id isReadByViewer updatedAt ${REACTION_FIELDS}
    number title url isDraft state createdAt body bodyHTML viewerCanUpdate additions deletions changedFiles reviewDecision
    headRefName baseRefName headRefOid isCrossRepository mergeable mergeStateStatus viewerDidAuthor
    author{${ACTOR_FIELDS}}
    commits{totalCount}
    labels(first:10){nodes{name color}}
    files(first:${FILES_PAGE_SIZE}){pageInfo{hasNextPage endCursor} nodes{path viewerViewedState}}
    timelineItems(last:${TIMELINE_MAX},itemTypes:[${TIMELINE_ITEM_TYPES}]){filteredCount nodes{__typename
      ...on IssueComment{${MESSAGE_FIELDS} viewerCanDelete createdAt author{${ACTOR_FIELDS}} ${REACTION_FIELDS}}
      ...on PullRequestReview{${MESSAGE_FIELDS} state submittedAt author{${ACTOR_FIELDS}} onBehalfOf(first:3){nodes{combinedSlug}} ${REACTION_FIELDS}}
      ...on PullRequestCommit{commit{abbreviatedOid messageHeadline messageBody url committedDate statusCheckRollup{state} signature{isValid}
        authors(first:3){nodes{name user{login avatarUrl(size:64)}}}}}
      ${EVENT_FRAGMENTS.join("\n      ")}
    }}
    reviewThreads(first:100){nodes{id isResolved isOutdated subjectType path line startLine originalLine originalStartLine diffSide startDiffSide
      viewerCanReply viewerCanResolve viewerCanUnresolve resolvedBy{login}
      comments(first:30){nodes{${MESSAGE_FIELDS} viewerCanDelete createdAt diffHunk author{${ACTOR_FIELDS}} pullRequestReview{id} ${REACTION_FIELDS}}}}}
    commitsLast: commits(last:1){nodes{commit{statusCheckRollup{state contexts(first:100){nodes{
      ...on CheckRun{status conclusion} ...on StatusContext{state}}}}}}}
  }}
}`;

const canWrite = ({ viewerPermission }) =>
  WRITE_PERMISSIONS.includes(viewerPermission);

async function getPullRequest({ repo, number, file, head_sha }) {
  const [owner, name] = parseRepo(repo);
  if (file) return { file_text: await getFileText(repo, file, head_sha) };
  const [data, files, stackData, claudeChat] = await Promise.all([
    graphql(DETAIL_QUERY, { owner, name, number }),
    getPullFiles(repo, number),
    graphql(STACK_QUERY, { owner, name }),
    findClaudeChat(repo, number),
  ]);
  const repository = data.repository;
  const pull = repository.pullRequest;
  const path2viewed = await getViewedStates(pull);
  const authors = [
    data.viewer,
    pull.author,
    ...pull.timelineItems.nodes.flatMap(timelineUsers),
    ...pull.reviewThreads.nodes.flatMap((thread) =>
      thread.comments.nodes.map((comment) => comment.author)
    ),
  ];
  return {
    repo,
    viewer: data.viewer.login,
    id: pull.id,
    is_read: pull.isReadByViewer ?? true,
    updated_at: pull.updatedAt,
    claude_chat: claudeChat,
    reactions: summarizeReactions(pull),
    number: pull.number,
    title: pull.title,
    url: pull.url,
    is_draft: pull.isDraft,
    state: pull.state,
    created_at: pull.createdAt,
    body: pull.body,
    body_html: withLastingImageLinks(pull.bodyHTML),
    can_edit: pull.viewerDidAuthor && pull.viewerCanUpdate,
    additions: pull.additions,
    deletions: pull.deletions,
    changed_files: pull.changedFiles,
    review_decision: pull.reviewDecision,
    head: pull.headRefName,
    base: pull.baseRefName,
    head_sha: pull.headRefOid,
    mergeable: pull.mergeable,
    merge_state: pull.mergeStateStatus,
    merge_methods: allowedMergeMethods(repository),
    viewer_can_merge: canWrite(repository),
    can_apply_suggestions:
      canWrite(repository) && pull.state === "OPEN" && !pull.isCrossRepository,
    can_expand: true,
    stack: buildStack(pull, stackData.repository.pullRequests.nodes),
    viewer_is_author: pull.viewerDidAuthor,
    author: pull.author?.login ?? "ghost",
    commits: pull.commits.totalCount,
    labels: pull.labels.nodes,
    checks: summarizeChecks(
      pull.commitsLast.nodes[0]?.commit.statusCheckRollup
    ),
    timeline: buildTimeline(pull),
    timeline_omitted: Math.max(
      0,
      pull.timelineItems.filteredCount - TIMELINE_MAX
    ),
    threads: pull.reviewThreads.nodes.map(summarizeThread),
    files: limitPatches(files).map((file) => ({
      ...file,
      viewed_state: path2viewed.get(file.path) ?? "UNVIEWED",
    })),
    avatars: await getAvatars(authors),
  };
}
