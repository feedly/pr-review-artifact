// The lines a patch leaves out, shown a few at a time as on GitHub: they become rows of the diff like the others.
import { EXPAND_LINES, IMMUTABLE_CACHE, SERVER } from "./config.js";
import { patchRowsOf } from "./patch.js";
import { currentDetail, st } from "./state.js";
import { payloadOf } from "./util.js";

const PATCH_CONTEXT_LINES = 3; // around each change, unless the file starts or ends there
const HUNK_HEADER = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)$/;
const WHOLE_FILE_STATUSES = ["added", "removed"];

// The rows on screen. A header has a `gap`, {index, down, up, all}, when lines are left out there; the last gap
// comes after the last hunk. The rows of the shown lines are marked `revealed`.
export function rowsOf(f) {
  if (!canExpand(f)) return patchRowsOf(f);
  const expansion = expansionOf(f);
  expansion.rows ??= buildRows(patchRowsOf(f), expansion);
  return expansion.rows;
}
const canExpand = (f) =>
  !!currentDetail()?.can_expand && !WHOLE_FILE_STATUSES.includes(f.status);

function expansionOf(f) {
  const key = `${f.path}\0${f.patch}`;
  if (!st.expansions.has(key))
    st.expansions.set(key, {
      lines: null, // of the whole file, once loaded
      index2shown: new Map(), // gap -> {down, up}: how many lines are shown at its top and at its end
      line2row: new Map(), // kept from one build to the next, since the colors are found by row
      rows: null,
    });
  return st.expansions.get(key);
}

// What the colors of the code are asked and kept for: other lines shown make it another piece of code.
export const shownCode = (f, rows) => ({
  path: f.path,
  patch: rows.some((row) => row.revealed)
    ? rows.map((row) => row.t + row.text).join("\n")
    : f.patch,
});

export async function revealLines(f, index, direction) {
  const expansion = expansionOf(f);
  expansion.lines ??= await loadLines(f);
  const { down, up } = expansion.index2shown.get(index) ?? NOTHING_SHOWN;
  expansion.index2shown.set(index, {
    down: { down: down + EXPAND_LINES, up: down, all: Infinity }[direction],
    up: direction === "up" ? up + EXPAND_LINES : up,
  });
  expansion.rows = null;
}
const NOTHING_SHOWN = { down: 0, up: 0 };

async function loadLines(f) {
  const { repo, number, head_sha } = currentDetail();
  const result = await st.mcp.callTool(
    SERVER,
    "get_pull_request",
    { repo, number, file: f.path, head_sha },
    { cache: IMMUTABLE_CACHE }
  );
  const lines = payloadOf(result).file_text.split("\n");
  if (lines.at(-1) === "") lines.pop();
  return lines;
}

function buildRows(patchRows, expansion) {
  const hunks = hunksOf(patchRows);
  const rows = [];
  let next = { o: 1, n: 1 }; // the first line after the hunk before
  hunks.forEach((hunk, index) => {
    rows.push(...rowsBefore(hunk, { index, next }, expansion), ...hunk.rows);
    next = hunk.next;
  });
  rows.push(...rowsAfter(hunks, next, expansion));
  return expansion.index2shown.size ? withCountedHeaders(rows) : rows;
}

function rowsBefore(hunk, { index, next }, expansion) {
  const size = hunk.n - next.n;
  if (size <= 0) return [hunk.header];
  const shown = expansion.index2shown.get(index) ?? NOTHING_SHOWN;
  const down = Math.min(shown.down, size);
  const up = Math.min(shown.up, size - down);
  const left = size - down - up;
  const above = contextRows(next, 0, down, expansion);
  const below = contextRows(next, size - up, up, expansion);
  if (!left) return [...above, ...below];
  const all = index > 0 && left <= EXPAND_LINES;
  const gap = { index, all, down: index > 0 && !all, up: !all };
  return [...above, { ...hunk.header, gap }, ...below];
}

// How many lines come after the last hunk is only known once the file is loaded.
function rowsAfter(hunks, next, expansion) {
  const { lines, index2shown } = expansion;
  const index = hunks.length;
  if (!index || endsFile(hunks.at(-1))) return [];
  const size = lines ? lines.length - next.n + 1 : Infinity;
  const down = Math.min(index2shown.get(index)?.down ?? 0, size);
  const above = contextRows(next, 0, down, expansion);
  if (down >= size) return above;
  return [...above, { t: "h", text: "", gap: { index, down: true } }];
}
const endsFile = ({ rows }) =>
  rows.slice(-PATCH_CONTEXT_LINES).filter((row) => row.t === "c").length <
  PATCH_CONTEXT_LINES;

function contextRows(next, from, count, { lines, line2row }) {
  return Array.from({ length: count }, (_, k) => {
    const n = next.n + from + k;
    if (!line2row.has(n))
      line2row.set(n, {
        t: "c",
        o: next.o + from + k,
        n,
        text: lines[n - 1],
        revealed: true,
      });
    return line2row.get(n);
  });
}

function hunksOf(patchRows) {
  const hunks = [];
  for (const row of patchRows) {
    if (row.t !== "h") {
      hunks.at(-1).rows.push(row);
      continue;
    }
    hunks.push({ header: row, rows: [] });
  }
  for (const hunk of hunks) {
    const [, o, n] = hunk.header.text.match(HUNK_HEADER).map(Number);
    const count = countLines(hunk.rows);
    hunk.n = count.n ? n : n + 1; // with no line in a version, the header gives the line before
    hunk.next = { o: count.o ? o + count.o : o + 1, n: hunk.n + count.n };
  }
  return hunks;
}
const countLines = (rows) => ({
  o: rows.filter((row) => row.t !== "a").length,
  n: rows.filter((row) => row.t !== "r").length,
});

// The lines shown around a hunk make it longer, and can join it to the one before.
function withCountedHeaders(rows) {
  return rows.map((row, k) => {
    const [, o, n, section] = row.text.match(HUNK_HEADER) ?? [];
    if (row.t !== "h" || !o) return row;
    const end = rows.findIndex((other, j) => j > k && other.t === "h");
    const hunk = rows.slice(k + 1, end < 0 ? rows.length : end);
    const count = countLines(hunk);
    const oldStart = hunk.find((other) => other.o)?.o ?? o;
    const newStart = hunk.find((other) => other.n)?.n ?? n;
    return {
      ...row,
      text: `@@ -${oldStart},${count.o} +${newStart},${count.n} @@${section}`,
    };
  });
}
