import { esc } from "../util.js";
import { st } from "../state.js";
import { codeId, highlightRows } from "../highlight.js";
import { rowsOf, shownCode } from "../expansion.js";
import { patchRowsOf, positionOf, rowRange } from "../patch.js";
import { composerHtml } from "./composer.js";
import { icon } from "./icons.js";
import { pendingHtml, threadHtml } from "./threads.js";

const ROW2SIGN = { a: "+", r: "-", c: " " };

// `data-row`, the index of a patch row, is on the table row in the unified view and on each cell in the split one.
export function diffTable(f, i, d) {
  const rows = rowsOf(f);
  const code = shownCode(f, rows);
  const composer = st.composer?.path === f.path ? st.composer : null;
  const diff = {
    index: i,
    rows,
    codeId: codeId(code),
    code: highlightRows(code, rows, repaintWhenReady(code, rows)),
    selected: composer && rowRange(rows, composer),
    notesAt: notesByRow(f, d),
    composer: () => composerHtml(d),
  };
  return st.diffView === "split" ? splitTable(diff) : unifiedTable(diff);
}

// The last lines of the code a thread was left on, as it was then: the diff may no longer have them.
export function hunkTable(path, patch, lineCount) {
  const f = { path, patch };
  const rows = patchRowsOf(f);
  const code = highlightRows(f, rows, repaintWhenReady(f, rows));
  const from = Math.max(1, rows.length - lineCount);
  return `<table class="d" data-code="${codeId(f)}">${rows
    .map((r, k) =>
      k < from || r.t === "h"
        ? ""
        : `<tr class="${r.t}"><td class="n">${r.o ?? ""}</td><td class="n">${
            r.n ?? ""
          }</td><td class="c" data-code-row="${k}">${codeHtml(
            r,
            k,
            code
          )}</td></tr>`
    )
    .join("")}</table>`;
}

function unifiedTable(diff) {
  const html = diff.rows.map((r, k) => {
    if (r.t === "h")
      return `<tr class="h">${
        r.gap
          ? `<td class="n ex" colspan="2">${expandButtons(r.gap)}</td>`
          : `<td class="n"></td><td class="n"></td>`
      }<td class="c">${esc(r.text)}</td></tr>`;
    const notes = diff.notesAt(r);
    return `<tr class="ln ${r.t} ${
      isSelected(diff, k) ? "sel" : ""
    }" data-row="${k}"><td class="n">${r.o ?? ""}</td><td class="n n2">${
      r.n ?? ""
    }${plusButton(
      diff,
      r,
      k
    )}</td><td class="c" data-code-row="${k}">${codeHtml(
      r,
      k,
      diff.code
    )}</td></tr>${
      notes ? `<tr class="x"><td colspan="3">${notes}</td></tr>` : ""
    }${
      diff.selected?.last === k
        ? `<tr class="x sel-x"><td colspan="3">${diff.composer()}</td></tr>`
        : ""
    }`;
  });
  return `<table class="d" data-code="${diff.codeId}">${html.join("")}</table>`;
}

function splitTable(diff) {
  const html = pairRows(diff.rows).map(({ header, left, right }) =>
    header
      ? `<tr class="h">${
          header.gap
            ? `<td class="n ex">${expandButtons(header.gap)}</td>`
            : `<td class="n"></td>`
        }<td class="c" colspan="3">${esc(header.text)}</td></tr>`
      : `<tr class="ln">${halfCells(diff, left, "left")}${halfCells(
          diff,
          right,
          "right"
        )}</tr>${splitNotes(diff, left, right)}`
  );
  return `<table class="d halves" data-code="${
    diff.codeId
  }"><colgroup><col class="cn"><col><col class="cn"><col></colgroup>${html.join(
    ""
  )}</table>`;
}

const DIRECTION2LABEL = {
  down: "Show more lines below",
  up: "Show more lines above",
  all: "Show the hidden lines",
};
const DIRECTION2ICON = { down: "foldDown", up: "foldUp", all: "unfold" };
const expandButtons = (gap) =>
  Object.keys(DIRECTION2LABEL)
    .filter((direction) => gap[direction])
    .map(
      (direction) =>
        `<button class="expand" data-act="expand-lines" data-gap="${
          gap.index
        }" data-direction="${direction}" aria-label="${
          DIRECTION2LABEL[direction]
        }" title="${DIRECTION2LABEL[direction]}">${icon(
          DIRECTION2ICON[direction]
        )}</button>`
    )
    .join("");

// Puts each run of removed lines next to the added lines that follow it. Halves are row indexes, or null.
function pairRows(rows) {
  const pairs = [];
  let k = 0;
  const takeRun = (type) => {
    const run = [];
    while (rows[k]?.t === type) run.push(k++);
    return run;
  };
  while (k < rows.length) {
    if (rows[k].t === "h") pairs.push({ header: rows[k++] });
    else if (rows[k].t === "c") pairs.push({ left: k, right: k++ });
    else {
      const removed = takeRun("r");
      const added = takeRun("a");
      for (let j = 0; j < Math.max(removed.length, added.length); j++)
        pairs.push({ left: removed[j] ?? null, right: added[j] ?? null });
    }
  }
  return pairs;
}

function halfCells(diff, k, half) {
  if (k === null) return `<td class="n none"></td><td class="c none"></td>`;
  const r = diff.rows[k];
  const tone = r.t === "c" ? "" : r.t; // "c" is also the class of the code cells
  const cell = (name) =>
    `class="${name} ${tone} ${
      isSelected(diff, k) ? "sel" : ""
    }" data-row="${k}" data-half="${half}"`;
  return `<td ${cell("n")}>${half === "left" ? r.o : r.n}${plusButton(
    diff,
    r,
    k
  )}</td><td ${cell("c")} data-code-row="${k}">${codeHtml(
    r,
    k,
    diff.code
  )}</td>`;
}

// Comments go under their own half: the old lines on the left, the new ones on the right.
function splitNotes(diff, left, right) {
  const noteRow = (leftHtml, rightHtml, name = "") =>
    leftHtml || rightHtml
      ? `<tr class="x ${name}"><td colspan="2">${leftHtml}</td><td colspan="2">${rightHtml}</td></tr>`
      : "";
  const oldLine = left !== right ? left : null;
  const notes = (k) => (k === null ? "" : diff.notesAt(diff.rows[k]));
  const composer = (k) =>
    k !== null && diff.selected?.last === k ? diff.composer() : "";
  return (
    noteRow(notes(oldLine), notes(right)) +
    noteRow(composer(oldLine), composer(right), "sel-x")
  );
}

function notesByRow(f, d) {
  const threads = d.threads.filter(
    (t) => t.path === f.path && t.line && !t.on_file
  );
  const pending = st.pending.filter((p) => p.path === f.path);
  return (row) => {
    const { side, line } = positionOf(row);
    const isHere = (target) => target.side === side && target.line === line;
    return (
      threads
        .filter(isHere)
        .map((t) => threadHtml(t, "diff"))
        .join("") + pending.filter(isHere).map(pendingHtml).join("")
    );
  };
}

const isSelected = ({ selected }, k) =>
  !!selected && k >= selected.first && k <= selected.last;

// GitHub refuses a comment on a line that isn't in its patch.
const plusButton = ({ index }, row, k) =>
  row.revealed
    ? ""
    : `<button class="plus" data-line="${index}:${k}" aria-label="Comment on line ${
        positionOf(row).line
      }" title="Click to comment, drag to pick several lines">+</button>`;

const codeHtml = (r, k, code) =>
  `<span class="sg">${ROW2SIGN[r.t]}</span>${code?.get(k) ?? esc(r.text)}`;

// The colors come after the code: puts them in the tables of this patch on screen by then.
const repaintWhenReady = (f, rows) => (code) => {
  for (const cell of document.querySelectorAll(
    `[data-code="${codeId(f)}"] [data-code-row]`
  )) {
    const k = +cell.dataset.codeRow;
    cell.innerHTML = codeHtml(rows[k], k, code);
  }
};
