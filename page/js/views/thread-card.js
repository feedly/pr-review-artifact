import { esc } from "../util.js";
import { threadRangeText } from "../patch.js";
import { hunkTable } from "./diff-table.js";
import { icon } from "./icons.js";
import { threadHtml } from "./threads.js";

const HUNK_LINES = 4;

// A comment left on the code, with the lines it is about as they were then.
export function threadCard(t, d, place) {
  const path = `<span dir="ltr">${esc(t.path)}</span>`;
  const hasFile = d.files.some((f) => f.path === t.path);
  const range = t.on_file ? "whole file" : threadRangeText(t);
  const lineCount = t.original_start_line
    ? t.original_line - t.original_start_line + 1
    : 1;
  return `<div class="box evb rthread"><div class="box-h rt-h">${
    hasFile
      ? `<button class="linkish path" data-act="go-to-thread" data-id="${esc(
          t.id
        )}" title="${esc(t.path)}">${path}</button>`
      : `<span class="path">${path}</span>`
  }<span class="mut">${range}</span>${
    t.outdated ? `<span class="outdated">Outdated</span>` : ""
  }${hasFile ? jumpButton(t) : ""}</div>${
    t.resolved || t.on_file || !t.diff_hunk
      ? ""
      : `<div class="rt-code">${hunkTable(
          t.path,
          t.diff_hunk,
          Math.max(HUNK_LINES, lineCount)
        )}</div>`
  }${threadHtml(t, place)}</div>`;
}

// The diff only has the threads whose lines are still in it.
function jumpButton(t) {
  const text = t.outdated
    ? "Jump to the file: these lines have changed since"
    : "Jump to the comment in the diff";
  return `<button class="bare tip rt-jump" data-act="go-to-thread" data-id="${esc(
    t.id
  )}" data-tip="${text}" aria-label="${text}">${icon("crossRef")}</button>`;
}
