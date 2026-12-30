// Committing a change suggested in a review comment to the pull request's branch.
import { SERVER } from "./config.js";
import { errorText, refresh } from "./actions.js";
import { currentDetail, st } from "./state.js";
import { payloadOf } from "./util.js";
import { renderDetail } from "./views/pull-detail.js";
import { render } from "./views/render.js";
import {
  applyTextKey,
  applyTitleKey,
  suggestionsOf,
  threadOfComment,
} from "./views/suggestion.js";
import { toast } from "./views/toast.js";

export const SUGGESTION_ACTIONS = {
  "apply-ask": askToApply,
  "apply-cancel": () => {
    st.applying = null;
    renderDetail();
  },
  "apply-now": applySuggestion,
};

function askToApply(button) {
  const { comment: id, place } = button.closest("[data-comment]").dataset;
  const index = +button.dataset.index;
  st.applying = { id, place, index };
  renderDetail();
  const title = document.querySelector(
    `[data-draft="${CSS.escape(applyTitleKey(id, index))}"]`
  );
  title.focus({ preventScroll: true });
  title.select();
}

async function applySuggestion(button) {
  const d = currentDetail();
  const { applying } = st;
  const { id, index } = applying;
  const thread = threadOfComment(d, id);
  const blob = suggestionsOf(button.closest("[data-comment]"))[index];
  const titleKey = applyTitleKey(id, index);
  const textKey = applyTextKey(id, index);
  const title = (st.texts[titleKey] ?? `Update ${thread.path}`).trim();
  if (!title) {
    toast("The commit needs a title.");
    return;
  }
  const args = {
    thread_id: thread.id,
    comment_id: id,
    original: linesOf(blob, "deletion"),
    suggested: linesOf(blob, "addition"),
    head_sha: d.head_sha,
    title,
    description: st.texts[textKey] ?? "",
  };
  st.busy.add(titleKey);
  renderDetail();
  try {
    const commit = payloadOf(
      await st.mcp.callTool(SERVER, "apply_suggestion", args)
    );
    d.head_sha = commit.sha;
    thread.resolved = commit.resolved;
    delete st.texts[titleKey];
    delete st.texts[textKey];
    if (st.applying === applying) st.applying = null;
    toast(`Committed ${commit.short_sha} to ${d.head}`, commit.url);
    refresh(d.repo, d.number);
  } catch (e) {
    toast(errorText(e, "apply it"));
  } finally {
    st.busy.delete(titleKey);
    render();
  }
}

// Exactly what is on screen: the server refuses to commit anything else.
const linesOf = (blob, kind) =>
  [...blob.querySelectorAll(`.blob-code-${kind}`)].map((cell) =>
    cell.textContent.replace(/\r?\n$/, "")
  );
