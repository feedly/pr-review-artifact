// The ```suggestion blocks of review comments, and what a file becomes with one applied.

export function hasSuggestion(markdown, suggested) {
  return suggestionBlocks(markdown).some((lines) =>
    isSameLines(lines, suggested)
  );
}

// `original` is what the person saw being replaced: anything else at these lines means the file isn't the one shown.
export function withSuggestion(text, { start, end, original, suggested }) {
  const lines = text.split("\n");
  const replaced = lines.slice(start - 1, end);
  if (!isSameLines(replaced.map(withoutReturn), original))
    throw new Error("these lines aren't the ones shown. Refresh the page.");
  const ending = returnOf(replaced[0]);
  const lastEnding = returnOf(replaced.at(-1));
  const added = suggested.map(
    (line, k) => line + (k === suggested.length - 1 ? lastEnding : ending)
  );
  return [...lines.slice(0, start - 1), ...added, ...lines.slice(end)].join(
    "\n"
  );
}

// Walks every fence, so that a suggestion quoted inside another code block isn't one.
function suggestionBlocks(markdown) {
  const blocks = [];
  let fence = null;
  for (const line of markdown.split(/\r?\n/)) {
    if (!fence) {
      const [, indent, marks, info] =
        line.match(/^( {0,3})(`{3,}|~{3,})\s*(.*)$/) ?? [];
      if (marks)
        fence = {
          indent,
          marks,
          lines: [],
          isSuggestion: /^suggestion\b/.test(info),
        };
    } else if (isClosing(line, fence.marks)) {
      if (fence.isSuggestion) blocks.push(fence.lines);
      fence = null;
    } else fence.lines.push(line.replace(new RegExp(`^${fence.indent}`), ""));
  }
  return blocks;
}
function isClosing(line, marks) {
  const [, closing] = line.match(/^ {0,3}(`{3,}|~{3,})\s*$/) ?? [];
  return closing?.startsWith(marks) ?? false;
}

const returnOf = (line) => (line.endsWith("\r") ? "\r" : "");
const withoutReturn = (line) => line.replace(/\r$/, "");
const isSameLines = (a, b) =>
  a.length === b.length && a.every((line, k) => line === b[k]);
