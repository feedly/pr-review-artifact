import { esc, safeUrl, store } from "../util.js";
import { st } from "../state.js";
import { icon } from "./icons.js";

const METHOD2LABEL = {
  squash: "Squash and merge",
  merge: "Create a merge commit",
  rebase: "Rebase and merge",
};
const METHOD2VERB = { squash: "Squash", merge: "Merge", rebase: "Rebase" };
const METHOD2EFFECT = {
  squash: (commits) =>
    `${commits} from this branch will be combined into one commit in the base branch.`,
  merge: () =>
    "All commits from this branch will be added to the base branch via a merge commit.",
  rebase: (commits) =>
    `${commits} from this branch will be rebased and added to the base branch.`,
};
// GitHub's mergeStateStatus values that let the merge through; UNSTABLE means only non-required checks fail.
const MERGEABLE_STATES = ["CLEAN", "UNSTABLE", "HAS_HOOKS"];

// The merge box is on screen twice: in the sidebar, and after the files as on GitHub.
export function mergeSection(d) {
  if (d.state !== "OPEN") return "";
  return `<section class="merge"><h4>Merge</h4>${statusLines(d)}${actionSlot(
    d,
    "side"
  )}</section>`;
}

export function mergeEnd(d) {
  if (d.state !== "OPEN") return "";
  const ready = canMerge(d) && MERGEABLE_STATES.includes(d.merge_state);
  return `<section class="merge merge-end ${
    ready ? "ready" : ""
  }" aria-label="Merge">${statusLines(d)}${actionSlot(d, "end")}</section>`;
}

export function renderMergeActions(d) {
  for (const el of document.querySelectorAll("[data-merge-place]"))
    el.innerHTML = mergeAction(d, el.dataset.mergePlace);
}

const actionSlot = (d, place) =>
  `<div class="mact" data-merge-place="${place}">${mergeAction(
    d,
    place
  )}</div>`;

export function mergeMethodOf(d) {
  const saved = store.get("merge-method:" + d.repo);
  return d.merge_methods.includes(saved) ? saved : d.merge_methods[0];
}

export function saveMergeMethod(d, method) {
  store.set("merge-method:" + d.repo, method);
}

function statusLines(d) {
  const lines = [reviewLine(d), checksLine(d), conflictLine(d), stackLine(d)];
  return lines
    .filter(Boolean)
    .map(
      ([tone, iconName, text]) =>
        `<div class="mline ${tone}">${icon(iconName)}<span>${text}</span></div>`
    )
    .join("");
}

function reviewLine(d) {
  if (d.review_decision === "APPROVED")
    return ["ok", "check", "Changes approved"];
  if (d.review_decision === "CHANGES_REQUESTED")
    return ["bad", "x", "Changes requested"];
  if (d.review_decision === "REVIEW_REQUIRED")
    return ["pend", "eye", "Review required"];
  return null;
}

function checksLine(d) {
  const c = d.checks;
  if (!c?.total) return null;
  if (c.state === "SUCCESS")
    return ["ok", "check", `All checks have passed (${c.passed}/${c.total})`];
  if (c.state === "FAILURE" || c.state === "ERROR")
    return ["bad", "x", `Some checks failed (${c.passed}/${c.total} passed)`];
  return ["pend", "eye", `Checks are running (${c.passed}/${c.total} done)`];
}

function conflictLine(d) {
  const base = `<span class="ref">${esc(d.base)}</span>`;
  if (d.mergeable === "CONFLICTING" || d.merge_state === "DIRTY")
    return ["bad", "x", `Conflicts with ${base}`];
  if (d.merge_state === "BEHIND")
    return [
      "pend",
      "x",
      `Out of date with ${base}: update the branch on GitHub`,
    ];
  if (d.merge_state === "BLOCKED")
    return ["bad", "x", "Blocked by the branch's protection rules"];
  return null;
}

function stackLine(d) {
  const parent = d.stack?.find((p) => p.head === d.base);
  return parent
    ? [
        "pend",
        "pr",
        `Merges into #${parent.number}'s branch, not the default branch`,
      ]
    : null;
}

// GitHub lets anyone with write access merge anyone's pull request; this page only merges yours.
const canMerge = (d) =>
  !!d.head_sha && d.viewer_can_merge && !d.is_draft && d.viewer_is_author;

function mergeAction(d, place) {
  if (!d.head_sha)
    return `<p class="mnote">Quit and reopen the Claude app to merge from here.</p>`;
  if (!d.viewer_can_merge)
    return `<p class="mnote">You can't merge in this repository.</p>`;
  if (d.is_draft)
    return `<p class="mnote">Draft: mark it ready for review on GitHub to merge.</p>`;
  const method = mergeMethodOf(d);
  if (!d.viewer_is_author)
    return `${splitButton(d, method, place, "This isn't your pull request")}
      <p class="mnote"><b>Not your pull request.</b> It's ${esc(
        d.author
      )}'s to merge. If you really need to, <a href="${esc(
      safeUrl(d.url)
    )}">merge it on GitHub ↗</a></p>`;
  if (st.merging.has(`${d.repo}#${d.number}`))
    return `<button class="primary mbtn" disabled><span class="spin"></span> Merging…</button>`;
  if (st.mergeStep?.place === place && st.mergeStep.name === "confirm")
    return confirmHtml(d, method);
  return splitButton(d, method, place, blockedReason(d));
}

function blockedReason(d) {
  if (MERGEABLE_STATES.includes(d.merge_state)) return "";
  return d.merge_state === "UNKNOWN"
    ? "GitHub is still checking whether it can be merged"
    : "GitHub won't merge it yet";
}

function splitButton(d, method, place, disabledReason) {
  const off = disabledReason ? `disabled title="${esc(disabledReason)}"` : "";
  const open = st.mergeStep?.place === place && st.mergeStep.name === "menu";
  const caret =
    d.merge_methods.length < 2
      ? ""
      : `<button class="primary split-caret" data-act="merge-menu" aria-expanded="${open}" aria-label="Choose how to merge" ${off}>${icon(
          "caretDown"
        )}</button>`;
  return `<div class="split"><button class="primary split-main" data-act="merge-ask" ${off}>${
    METHOD2LABEL[method]
  }</button>${caret}${open ? methodMenu(d, method) : ""}</div>`;
}

function methodMenu(d, method) {
  const commits = d.commits === 1 ? "The 1 commit" : `The ${d.commits} commits`;
  return `<div class="mmenu" role="group" aria-label="How to merge">${d.merge_methods
    .map(
      (m) =>
        `<button data-act="merge-method" data-method="${m}" aria-pressed="${
          m === method
        }"><span class="mmenu-c">${
          m === method ? icon("check") : ""
        }</span><span><b>${METHOD2LABEL[m]}</b><small>${METHOD2EFFECT[m](
          commits
        )}</small></span></button>`
    )
    .join("")}</div>`;
}

function confirmHtml(d, method) {
  return `<div class="mconfirm" role="alertdialog" aria-label="Confirm merge"><span>${
    METHOD2VERB[method]
  } #${d.number} into <span class="ref">${esc(d.base)}</span>?</span>
    <div class="mconfirm-btns"><button data-act="merge-cancel">Cancel</button><button class="primary" data-act="merge-now">Confirm ${METHOD2VERB[
      method
    ].toLowerCase()}</button></div></div>`;
}
