import { esc } from "../util.js";
import { st } from "../state.js";
import { icon } from "./icons.js";
import { reviewBadge, sizeOf } from "./components.js";

// Top to bottom like GitHub's stack menu, numbered from the bottom: the PR closest to the base branch is 1.
export function stackSection(d) {
  if (!d.stack?.length) return "";
  const position = d.stack.length - d.stack.findIndex((p) => p.current);
  const rows = d.stack.map((p) => stackRow(p)).join("");
  const base = `<div class="stk stk-base"><span class="stk-dot"></span><span class="ref">${esc(
    d.stack.at(-1).base
  )}</span></div>`;
  return `<section class="stack"><h4>Stack <span class="mut">${position}/${d.stack.length}</span></h4>
    <div class="stk-list">${rows}${base}</div></section>`;
}

function stackRow(p) {
  const tone = p.is_draft ? "s-draft" : "s-open";
  const size = sizeOf(p);
  const approved =
    p.review_decision === "APPROVED" ? reviewBadge("APPROVED", "mini") : "";
  const current = p.current
    ? `class="stk cur" aria-current="page"`
    : `class="stk"`;
  const title = esc(p.title);
  return `<a ${current} href="#pr-${st.view.repoKey}-${
    p.number
  }" title="${title}">
    <span class="stk-icon ${tone}">${icon(
    "pr"
  )}</span><span class="stk-t">${title}</span>
    <span class="stk-m">#${
      p.number
    }<span class="sz sz-${size.toLowerCase()}">${size}</span>${approved}</span></a>`;
}
