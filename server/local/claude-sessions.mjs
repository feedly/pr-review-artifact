// Finds the Claude Code chat of a pull request: the one that wrote it, or else the one started from the page about it.
import { open, readFile, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { listFiles } from "./files.mjs";

// The desktop app's own files, with no documented format: a miss only means a new session.
const CLAUDE_SESSIONS_DIR =
  process.env.CLAUDE_SESSIONS_DIR ||
  join(homedir(), "Library/Application Support/Claude/claude-code-sessions");

const CLAUDE_TRANSCRIPTS_DIR =
  process.env.CLAUDE_TRANSCRIPTS_DIR || join(homedir(), ".claude/projects");

const TRANSCRIPT_HEAD_BYTES = 512 * 1024;

// The start of askPrompt in page/js/actions.js: sessions are recognized by it, so change both together.
const PAGE_PROMPT_PATTERN =
  /I'm reviewing pull request ([\w.-]+\/[\w.-]+#\d+) "/g;

// The page asks every few seconds, so only the files that changed are read again.
const path2session = new Map(); // path -> {version, value}
const path2asked = new Map();

export async function findClaudeSession(repo, number) {
  const sessions = await listClaudeSessions();
  return (
    findAuthorSession(sessions, repo, number) ??
    (await findReviewSession(sessions, `${repo}#${number}`))
  );
}

// What the page shows of it.
export async function findClaudeChat(repo, number) {
  const session = await findClaudeSession(repo, number);
  return session && { title: session.title };
}

// The app marks the pull requests a session opened with `own`. It didn't always: the first session that wrote to the
// branch is then the author.
function findAuthorSession(sessions, repo, number) {
  const candidates = sessions.flatMap((session) => {
    const pull = session.prs.find(
      (pr) => pr.repo === repo && pr.prNumber === number
    );
    return pull ? [{ session, pull }] : [];
  });
  const author =
    candidates.find(({ pull }) => pull.own) ??
    candidates.filter(hasWrittenBranch).sort(byCreation)[0];
  return author?.session ?? null;
}
const hasWrittenBranch = ({ session, pull }) =>
  !pull.onlySeen &&
  !pull.notOwnRead &&
  session.writtenBranches.some((written) =>
    written.endsWith(`\0${pull.branch}`)
  );
const byCreation = (a, b) => a.session.createdAt - b.session.createdAt;

// The latest session whose first messages hold the page's prompt for this pull request.
async function findReviewSession(sessions, pull) {
  const id2transcript = await mapClaudeTranscripts();
  for (const session of sessions) {
    const transcript = id2transcript.get(session.cliSessionId);
    if (transcript && (await pullsAskedAbout(transcript)).has(pull))
      return session;
  }
  return null;
}

// The app can't open an archived session from a link, so those are left out.
async function listClaudeSessions() {
  const paths = await listFiles(CLAUDE_SESSIONS_DIR, /^local_.*\.json$/);
  const sessions = await Promise.all(paths.map(readSession));
  return sessions
    .filter((session) => session?.sessionId && !session.isArchived)
    .sort((a, b) => b.lastActivityAt - a.lastActivityAt);
}

const readSession = (path) =>
  remember(
    path2session,
    path,
    ({ mtimeMs }) => mtimeMs,
    async () => {
      const session = JSON.parse(await readFile(path, "utf8"));
      return {
        sessionId: session.sessionId,
        cliSessionId: session.cliSessionId,
        title: session.title ?? null,
        isArchived: !!session.isArchived,
        createdAt: session.createdAt ?? 0,
        lastActivityAt: session.lastActivityAt ?? 0,
        prs: session.prs ?? [],
        writtenBranches: session.writtenBranches ?? [],
      };
    }
  );

async function mapClaudeTranscripts() {
  const paths = await listFiles(CLAUDE_TRANSCRIPTS_DIR, /\.jsonl$/);
  return new Map(paths.map((path) => [basename(path, ".jsonl"), path]));
}

// A transcript only grows, so its start is final once it is long enough.
async function pullsAskedAbout(transcript) {
  const pulls = await remember(
    path2asked,
    transcript,
    ({ size }) => Math.min(size, TRANSCRIPT_HEAD_BYTES),
    async () => findPagePrompts(await readHead(transcript))
  );
  return pulls ?? new Set();
}

// Null when the file can't be read: the app may be writing it.
async function remember(cache, path, versionOf, read) {
  try {
    const version = versionOf(await stat(path));
    const known = cache.get(path);
    if (known?.version === version) return known.value;
    const value = await read();
    cache.set(path, { version, value });
    return value;
  } catch {
    return cache.get(path)?.value ?? null;
  }
}

// Only what the person wrote counts: a tool's output can quote the prompt of another session.
function findPagePrompts(head) {
  const pulls = new Set();
  for (const line of head.split("\n")) {
    if (!line.includes('"user"')) continue;
    for (const [, pull] of typedText(line).matchAll(PAGE_PROMPT_PATTERN))
      pulls.add(pull);
  }
  return pulls;
}

async function readHead(path) {
  const file = await open(path);
  try {
    const { buffer, bytesRead } = await file.read({
      buffer: Buffer.alloc(TRANSCRIPT_HEAD_BYTES),
      position: 0,
    });
    return buffer.toString("utf8", 0, bytesRead);
  } finally {
    await file.close();
  }
}

function typedText(line) {
  const entry = parseEntry(line);
  if (entry?.type !== "user" || entry.isSidechain) return "";
  const content = entry.message?.content;
  if (typeof content === "string") return content;
  return (content ?? [])
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n");
}
// The last line of a head is cut anywhere.
function parseEntry(line) {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}
