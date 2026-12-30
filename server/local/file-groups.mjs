// The kinds of files the page tells apart, such as tests: how the person colors and folds them.
export const GROUP_COLORS = ["green", "blue", "yellow", "purple", "gray"];
const NAME_MAX_CHARS = 30;

// What someone wrote by hand, or an earlier version saved, may not be valid: the page then uses its defaults.
export function readFileGroups(config) {
  try {
    return config.file_groups ? parseFileGroups(config.file_groups) : null;
  } catch {
    return null;
  }
}

export function parseFileGroups({ colors = true, groups } = {}) {
  if (!Array.isArray(groups) || !groups.length)
    throw new Error("file_groups needs a list of groups");
  const parsed = groups.map(parseGroup);
  if (parsed.filter(({ paths }) => !paths).length !== 1)
    throw new Error(
      "Exactly one group has no paths: the one for all the other files"
    );
  return { colors: colors !== false, groups: parsed };
}

function parseGroup({ name, color, fold, paths } = {}) {
  const text = typeof name === "string" ? name.trim() : "";
  if (!text || text.length > NAME_MAX_CHARS)
    throw new Error(
      `A group needs a name of at most ${NAME_MAX_CHARS} characters`
    );
  if (!GROUP_COLORS.includes(color))
    throw new Error(`${text}: the color is one of ${GROUP_COLORS.join(", ")}`);
  if (paths == null) return { name: text, color };
  const patterns = Array.isArray(paths)
    ? paths.map((path) => String(path).trim()).filter(Boolean)
    : [];
  if (!patterns.length) throw new Error(`${text}: write at least one path`);
  return { name: text, color, fold: !!fold, paths: patterns };
}
