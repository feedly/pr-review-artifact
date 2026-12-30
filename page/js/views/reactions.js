import { REACTION2EMOJI } from "../config.js";
import { esc } from "../util.js";
import { st } from "../state.js";
import { icon } from "./icons.js";

// `subject` is whatever GitHub lets people react to: the description, a comment, a review.
export function reactions(subject) {
  if (!subject.reactions) return "";
  return `<div class="reacts" data-reacts="${esc(subject.id)}">${reactionsHtml(
    subject
  )}</div>`;
}

// The same comment can be on screen twice, in the timeline and in the diff.
export function renderReactions(subject) {
  for (const el of document.querySelectorAll(
    `[data-reacts="${CSS.escape(subject.id)}"]`
  ))
    el.innerHTML = reactionsHtml(subject);
}

export function findSubject(d, id) {
  return [d, ...d.timeline, ...d.threads.flatMap((t) => t.comments)].find(
    (subject) => subject.id === id
  );
}

function reactionsHtml(subject) {
  const open = st.reactionPicker === subject.id;
  return `<button class="react-add" data-act="pick-reaction" aria-expanded="${open}" aria-label="Add a reaction" title="Add a reaction">${icon(
    "smiley"
  )}</button>${open ? picker(subject) : ""}${subject.reactions
    .map(
      (r) =>
        `<button class="react tip tip-start" data-act="react" data-content="${
          r.content
        }" aria-pressed="${r.mine}" data-tip="${esc(
          whoText(r)
        )}" aria-label="${esc(whoText(r))}">${REACTION2EMOJI[r.content]} ${
          r.count
        }</button>`
    )
    .join("")}`;
}

function picker(subject) {
  const mine = subject.reactions.filter((r) => r.mine).map((r) => r.content);
  return `<span class="react-pop" role="group" aria-label="Reactions">${Object.entries(
    REACTION2EMOJI
  )
    .map(
      ([content, emoji]) =>
        `<button data-act="react" data-content="${content}" aria-pressed="${mine.includes(
          content
        )}" aria-label="${nameOf(content)}">${emoji}</button>`
    )
    .join("")}</span>`;
}

const nameOf = (content) => content.toLowerCase().replace("_", " ");
function whoText(r) {
  const others = r.count - r.who.length;
  const names = r.who.join(", ") + (others > 0 ? ` and ${others} more` : "");
  return `${names} reacted with ${nameOf(r.content)}`;
}
