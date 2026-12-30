import { getAvatars } from "../github/avatars.mjs";
import { ghJson, ghText, graphql, mutate } from "../github/client.mjs";
import { getSubjects, subjectKey } from "../github/notification-subjects.mjs";
import { followedRepos, parseRepo } from "../local/config.mjs";

const NOTIFICATIONS_PER_REPO = 40;
const NOTIFICATIONS_MAX = 80;

const SUBJECT_TYPE2PATH = {
  CheckSuite: "actions",
  Release: "releases",
  Discussion: "discussions",
  Commit: "commits",
};

export const NOTIFICATION_TOOLS = [
  {
    name: "list_notifications",
    description:
      "The viewer's GitHub notifications (read and unread) for the served repositories, newest first, with each pull request's or issue's author, state, size, participants and latest comment.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true },
    handler: listNotifications,
  },
  {
    name: "mark_notification_read",
    description: "Mark one notification thread as read.",
    inputSchema: {
      type: "object",
      properties: { thread_id: { type: "string" } },
      required: ["thread_id"],
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
    },
    handler: markNotificationRead,
  },
  {
    name: "mark_notification_done",
    description:
      "Mark one notification thread as done, which removes it from the inbox.",
    inputSchema: {
      type: "object",
      properties: { thread_id: { type: "string" } },
      required: ["thread_id"],
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
    },
    handler: markNotificationDone,
  },
  {
    name: "unsubscribe_notification",
    description:
      "Unsubscribe from the pull request or issue of one notification thread: GitHub then notifies only for mentions and participation. The notification stays in the inbox.",
    inputSchema: {
      type: "object",
      properties: { thread_id: { type: "string" } },
      required: ["thread_id"],
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
    },
    handler: unsubscribeNotification,
  },
];

// Per repository rather than the global inbox, so only the served repositories show and each gets its share.
async function listNotifications() {
  const pages = await Promise.all(
    followedRepos().map((repo) =>
      ghJson([
        "api",
        `repos/${repo}/notifications?all=true&per_page=${NOTIFICATIONS_PER_REPO}`,
      ])
    )
  );
  const threads = pages
    .flat()
    .sort((left, right) => right.updated_at.localeCompare(left.updated_at))
    .slice(0, NOTIFICATIONS_MAX)
    .map(summarizeThreadNotification);
  const { viewer, subjects } = await getSubjects(threads).catch((error) => {
    console.error(
      `list_notifications: no details for the subjects: ${error.message}`
    );
    return { viewer: null, subjects: new Map() };
  });
  const notifications = threads.map((thread) => ({
    ...thread,
    subject: subjects.get(subjectKey(thread)) ?? null,
  }));
  const users = [
    viewer,
    ...[...subjects.values()].flatMap((subject) => [
      subject.authorUser,
      ...subject.participantUsers,
    ]),
  ];
  for (const subject of subjects.values()) {
    delete subject.authorUser;
    delete subject.participantUsers;
  }
  return {
    viewer: viewer?.login ?? null,
    notifications,
    avatars: await getAvatars(users),
  };
}

async function markNotificationRead({ thread_id }) {
  await checkThread(thread_id);
  await ghText(["api", "-X", "PATCH", `notifications/threads/${thread_id}`]);
  return { thread_id, unread: false };
}

async function markNotificationDone({ thread_id }) {
  await checkThread(thread_id);
  await ghText(["api", "-X", "DELETE", `notifications/threads/${thread_id}`]);
  return { thread_id, done: true };
}

async function unsubscribeNotification({ thread_id }) {
  const { repo, number } = summarizeThreadNotification(
    await checkThread(thread_id)
  );
  if (!number)
    throw new Error("Only pull requests and issues can be unsubscribed from.");
  const [owner, name] = parseRepo(repo);
  const data = await graphql(
    "query($owner:String!,$name:String!,$number:Int!){repository(owner:$owner,name:$name){issueOrPullRequest(number:$number){...on PullRequest{id} ...on Issue{id}}}}",
    { owner, name, number }
  );
  await mutate("updateSubscription", "subscribable{viewerSubscription}", {
    subscribableId: data.repository.issueOrPullRequest.id,
    state: "UNSUBSCRIBED",
  });
  return { thread_id, subscribed: false };
}

async function checkThread(threadId) {
  if (!/^\d+$/.test(String(threadId)))
    throw new Error(`Invalid thread id: ${threadId}`);
  const thread = await ghJson(["api", `notifications/threads/${threadId}`]);
  parseRepo(thread.repository.full_name);
  return thread;
}

function summarizeThreadNotification(thread) {
  const repo = thread.repository.full_name;
  const number =
    Number(thread.subject.url?.match(/\/(?:pulls|issues)\/(\d+)$/)?.[1]) ||
    null;
  return {
    id: thread.id,
    repo,
    unread: thread.unread,
    reason: thread.reason,
    updated_at: thread.updated_at,
    last_read_at: thread.last_read_at,
    type: thread.subject.type,
    title: thread.subject.title,
    number,
    url: subjectHtmlUrl(repo, thread.subject.type, number),
  };
}

function subjectHtmlUrl(repo, type, number) {
  if (type === "PullRequest" && number)
    return `https://github.com/${repo}/pull/${number}`;
  if (type === "Issue" && number)
    return `https://github.com/${repo}/issues/${number}`;
  return `https://github.com/${repo}/${SUBJECT_TYPE2PATH[type] ?? ""}`;
}
