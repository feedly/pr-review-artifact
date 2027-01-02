// Keeps what is on screen up to date: a quick check, often, and a reload only when something changed on GitHub.
import {
  CHANGES_CHECK_SECONDS,
  RELOAD_WITHOUT_CHECK_SECONDS,
  SERVER,
} from "./config.js";
import { isDenial, listArguments, onDetail, onList, onNotifs } from "./data.js";
import { currentDetail, listKey, repoOf, st } from "./state.js";
import { refreshSearch } from "./search.js";
import { payloadOf } from "./util.js";
import { renderClaudeChat } from "./views/claude-chat.js";
import { renderFresh, renderTop } from "./views/top-bar.js";

// This computer's clock may be a little ahead of GitHub's.
const CLOCK_GAP_MS = 5000;
const FRESH = { cache: false };

let checking = false;
let checkOff = false;

export function followChanges() {
  setInterval(checkChanges, CHANGES_CHECK_SECONDS * 1000);
  addEventListener("focus", checkChanges);
  document.addEventListener("visibilitychange", checkChanges);
}

export async function reloadShown() {
  const shown = shownEntries();
  for (const { entry } of shown) entry.loading = true;
  renderTop();
  await Promise.all(shown.map(({ reload }) => reload()));
}

// The pull request on screen comes first, with the list behind it.
function shownEntries() {
  if (st.section === "notifications" && !st.view)
    return [{ entry: st.notifs, reload: reloadNotifications }];
  const { repo } = repoOf(st.repoKey);
  if (!repo) return [];
  const state = st.listState;
  const list = {
    part: "list",
    entry: (st.lists[listKey(repo, state)] ||= {}),
    reload: () => reloadLists(repo, state),
  };
  if (!st.view) return [list];
  const { number } = st.view;
  const pull = {
    part: "pull",
    entry: (st.details[`${repo}#${number}`] ||= {}),
    reload: () => reloadPull(repo, number),
  };
  return [pull, list];
}

async function checkChanges() {
  if (checking || !st.mcp || document.visibilityState !== "visible") return;
  checking = true;
  try {
    await updateShown();
  } finally {
    checking = false;
  }
  renderFresh();
}
async function updateShown() {
  const shown = shownEntries().filter(({ part }) => part);
  if (!shown.length) return;
  const latest = await askLatestChanges();
  if (latest) {
    if (latest.pull) followClaudeChat(shown[0].entry.data, latest.pull);
    await Promise.all(shown.map((item) => follow(item, latest[item.part])));
  } else await reloadIfOld(shown[0]);
}
// A chat starts without anything changing on GitHub, so it is no part of the signature.
function followClaudeChat(d, { claude_chat: chat }) {
  if (!d || chat === undefined || d.claude_chat?.title === chat?.title) return;
  d.claude_chat = chat;
  if (d === currentDetail()) renderClaudeChat();
}
// Null when the server can't tell, which an older one never can.
async function askLatestChanges() {
  if (checkOff) return null;
  const { repo } = repoOf(st.repoKey);
  const args = { repo, ...(st.view && { number: st.view.number }) };
  try {
    const latest = payloadOf(
      await st.mcp.callTool(SERVER, "get_latest_changes", args, FRESH)
    );
    return latest?.list ? latest : null;
  } catch (e) {
    checkOff = isDenial(e) || /Unknown tool/.test(e?.message);
    return null;
  }
}
async function follow({ entry, reload }, latest) {
  if (!latest || !entry.data || entry.loading) return;
  const { signature, updated_at } = latest;
  const hasChanged = entry.signature
    ? entry.signature !== signature
    : Date.parse(updated_at) > entry.at - CLOCK_GAP_MS;
  if (!hasChanged) entry.at = Date.now();
  if (!hasChanged || (await reload())) entry.signature = signature;
}
async function reloadIfOld({ entry, reload }) {
  const isOld = Date.now() - entry.at > RELOAD_WITHOUT_CHECK_SECONDS * 1000;
  if (entry.data && !entry.loading && isOld) await reload();
}

// A merge moves a pull request from one list to the other, so both follow; the one on screen goes first.
async function reloadLists(repo, shownState) {
  const isReloaded = await reloadList(repo, shownState);
  refreshSearch();
  const otherState = shownState === "open" ? "closed" : "open";
  if (st.lists[listKey(repo, otherState)]?.data) reloadList(repo, otherState);
  return isReloaded;
}
const reloadList = (repo, state) =>
  reload("list_pull_requests", listArguments(repo, state), (ev) =>
    onList(repo, listKey(repo, state), ev)
  );
const reloadPull = (repo, number) =>
  reload("get_pull_request", { repo, number }, (ev) =>
    onDetail(`${repo}#${number}`, ev)
  );
const reloadNotifications = () => reload("list_notifications", {}, onNotifs);
// Asked for directly rather than by invalidating the watch, so there is always an answer to show.
async function reload(tool, args, onEvent) {
  try {
    const result = await st.mcp.callTool(SERVER, tool, args, FRESH);
    onEvent({ type: "data", result });
    return true;
  } catch (error) {
    onEvent({ type: "error", error });
    return false;
  }
}
