// Reads GitHub's patches: rows, line positions and ranges.
const patch2rows = new Map();
// Only what the patch holds: rowsOf in expansion.js adds the lines shown around it.
export function patchRowsOf(f) {
  if (!patch2rows.has(f.patch)) patch2rows.set(f.patch, parsePatch(f.patch));
  return patch2rows.get(f.patch);
}
// A removed line is numbered in the old version (LEFT), any other in the new one (RIGHT).
export const positionOf = (row) =>
  row.t === "r"
    ? { side: "LEFT", line: row.o }
    : { side: "RIGHT", line: row.n };
export const rowIndexAt = (rows, side, line) =>
  rows.findIndex((row) => {
    const position = row.t !== "h" && positionOf(row);
    return position && position.side === side && position.line === line;
  });
// The first and last rows of a comment's lines, or null when the diff doesn't show them.
export function rowRange(rows, target) {
  if (!target.line) return null;
  const last = rowIndexAt(rows, target.side, target.line);
  if (last < 0) return null;
  const first = target.start_line
    ? rowIndexAt(rows, target.start_side ?? target.side, target.start_line)
    : last;
  return { first: first < 0 ? last : Math.min(first, last), last };
}
export function targetOfRows(path, rows, from, to) {
  const [first, last] = [Math.min(from, to), Math.max(from, to)];
  const target = { path, ...positionOf(rows[last]) };
  if (first === last) return target;
  const start = positionOf(rows[first]);
  return { ...target, start_line: start.line, start_side: start.side };
}
// GitHub only takes a range inside one hunk: stops at the hunk's edge on the way from `from` to `to`.
export function clampToHunk(rows, from, to) {
  const step = to < from ? -1 : 1;
  let k = from;
  while (k !== to && rows[k + step] && rows[k + step].t !== "h") k += step;
  return k;
}
// Nor does it take comments on the lines shown around the patch.
export function clampToPatch(rows, from, to) {
  const end = clampToHunk(rows, from, to);
  const step = end < from ? -1 : 1;
  let k = from;
  while (k !== end && !rows[k + step].revealed) k += step;
  return k;
}
const lineName = (side, line) => `${side === "LEFT" ? "L" : "R"}${line}`;
export function rangeText(target) {
  if (!target.line) return "";
  const end = lineName(target.side, target.line);
  return target.start_line
    ? `lines ${lineName(
        target.start_side ?? target.side,
        target.start_line
      )} to ${end}`
    : `line ${end}`;
}
// Where a thread was left: the lines it had then, when the diff no longer shows them.
export const threadRangeText = (t) =>
  rangeText({
    side: t.side,
    start_side: t.start_side,
    line: t.line ?? t.original_line,
    start_line: t.line ? t.start_line : t.original_start_line,
  });
const ROW2SIGN = { a: "+", r: "-", c: " " };
export function snippetOf(rows, target) {
  const range = rowRange(rows, target);
  if (!range) return "";
  return rows
    .slice(range.first, range.last + 1)
    .map((row) => ROW2SIGN[row.t] + row.text)
    .join("\n");
}
export function parsePatch(patch) {
  const rows = [];
  let o = 0,
    n = 0;
  for (const line of patch.split("\n")) {
    const h = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (h) {
      o = +h[1];
      n = +h[2];
      rows.push({ t: "h", text: line });
      continue;
    }
    if (line.startsWith("\\")) continue;
    const c = line[0],
      text = line.slice(1);
    if (c === "+") rows.push({ t: "a", n: n++, text });
    else if (c === "-") rows.push({ t: "r", o: o++, text });
    else rows.push({ t: "c", o: o++, n: n++, text });
  }
  return rows;
}
