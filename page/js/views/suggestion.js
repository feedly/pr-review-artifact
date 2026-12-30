// The buttons under a suggested change. GitHub's HTML for the change is in the comment's shadow root: they are put
// in a slot of it, so they stay in the page, with its styles and its events.
import { esc } from "../util.js";
import { currentDetail, st } from "../state.js";

export const applyTitleKey = (id, index) => `apply-title:${id}:${index}`;
export const applyTextKey = (id, index) => `apply-text:${id}:${index}`;

export const suggestionsOf = (host) => [
  ...host.shadowRoot.querySelectorAll(".js-suggested-changes-blob"),
];
export const threadOfComment = (d, id) =>
  d.threads.find((t) => t.comments.some((c) => c.id === id));

export function mountSuggestions(host) {
  const d = currentDetail();
  const { comment: id, place } = host.dataset;
  const thread = d && id && threadOfComment(d, id);
  if (!thread || !canApply(d, thread)) return;
  suggestionsOf(host).forEach((blob, index) => {
    const slot = document.createElement("slot");
    slot.name = `suggestion-${index}`;
    blob.append(slot);
    const foot = document.createElement("div");
    foot.slot = slot.name;
    foot.className = "sg-foot";
    foot.innerHTML = footHtml(d, thread, { id, place, index });
    host.append(foot);
  });
}

// An older server doesn't say it can.
const canApply = (d, thread) =>
  d.can_apply_suggestions &&
  !thread.outdated &&
  !thread.resolved &&
  !!st.mcp &&
  !st.hostDown;

function footHtml(d, thread, { id, place, index }) {
  const { applying } = st;
  const isAsking =
    applying?.id === id && applying.place === place && applying.index === index;
  if (!isAsking)
    return `<button class="small" data-act="apply-ask" data-index="${index}">Apply suggestion</button>`;
  const titleKey = applyTitleKey(id, index);
  const textKey = applyTextKey(id, index);
  const busy = st.busy.has(titleKey);
  return `<div class="sg-form"><input type="text" data-draft="${esc(
    titleKey
  )}" aria-label="Commit title" value="${esc(
    st.texts[titleKey] ?? `Update ${thread.path}`
  )}"><textarea rows="2" data-draft="${esc(
    textKey
  )}" placeholder="Add an optional extended description…" aria-label="Commit description">${esc(
    st.texts[textKey] ?? ""
  )}</textarea><div class="sg-btns"><span class="mut">Commits to <span class="ref">${esc(
    d.head
  )}</span></span><button data-act="apply-cancel" ${
    busy ? "disabled" : ""
  }>Cancel</button><button class="primary" data-act="apply-now" ${
    busy ? "disabled" : ""
  }>${busy ? "Committing…" : "Commit changes"}</button></div></div>`;
}
