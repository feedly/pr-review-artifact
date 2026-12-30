// Tells the kinds of files of a pull request apart (code, tests, …), to color them and to fold the secondary ones.
import {
  DEFAULT_FILE_GROUPS,
  FOLD_MAIN_MIN_LINES,
  GROUP_COLORS,
  SMALL_FILES,
  SMALL_LINES,
} from "./config.js";
import { st } from "./state.js";

export const fileGroups = () => st.fileGroups ?? DEFAULT_FILE_GROUPS;
export const isMainGroup = (group) => !group.paths;

// The first group with a matching path, or else the main one.
export function groupOf(f) {
  const { groups, matchers } = compiledGroups();
  const index = matchers.findIndex((matches) => matches?.(f.path));
  return groups[index] ?? groups.find(isMainGroup);
}

// The groups of the pull request's files, in the order of the settings, the main one first.
export function groupsIn(d) {
  const present = new Set(d.files.map(groupOf));
  return [...fileGroups().groups]
    .sort((left, right) => isMainGroup(right) - isMainGroup(left))
    .filter((group) => present.has(group));
}

export const groupColor = (group) =>
  fileGroups().colors && GROUP_COLORS.includes(group.color)
    ? `var(--group-${group.color})`
    : null;
export const groupStyle = (group) => {
  const color = group && groupColor(group);
  return color ? `--gc:${color}` : "";
};

// In a large pull request, so that it opens on the code. One made mostly of tests stays open.
export const isFoldedAtFirst = (d, f) => !!groupOf(f).fold && isWorthFolding(d);

const pull2worthFolding = new WeakMap();
function isWorthFolding(d) {
  const { groups } = compiledGroups();
  const known = pull2worthFolding.get(d);
  if (known?.groups === groups) return known.answer;
  const linesOf = (f) => f.additions + f.deletions;
  const mainLines = d.files
    .filter((f) => isMainGroup(groupOf(f)))
    .reduce((sum, f) => sum + linesOf(f), 0);
  const isLarge =
    d.additions + d.deletions > SMALL_LINES || d.files.length > SMALL_FILES;
  const answer = isLarge && mainLines >= FOLD_MAIN_MIN_LINES;
  pull2worthFolding.set(d, { groups, answer });
  return answer;
}

let compiled = null;
function compiledGroups() {
  const { groups } = fileGroups();
  if (compiled?.groups !== groups)
    compiled = {
      groups,
      matchers: groups.map(({ paths }) => paths && matcherOf(paths)),
    };
  return compiled;
}
// "tests" or "*.test.*" is the name of a folder or file at any depth; "docs/api" is a path from the root.
function matcherOf(paths) {
  const patterns = paths.map((path) => {
    const trimmed = path.replace(/^\/+|\/+$/g, "");
    const source = trimmed
      .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
      .replaceAll("*", "[^/]*");
    const start = path.replace(/\/+$/, "").includes("/") ? "^" : "(?:^|/)";
    return `${start}${source}(?:/|$)`;
  });
  const matcher = new RegExp(patterns.join("|"));
  return (path) => matcher.test(path);
}
