// Turns rendered comments back into Markdown, to quote them.

const BLOCKS = new Set(
  "P DIV H1 H2 H3 H4 H5 H6 UL OL TABLE BLOCKQUOTE DETAILS HR".split(" ")
);
const TAG2MARK = {
  STRONG: "**",
  B: "**",
  EM: "_",
  I: "_",
  DEL: "~~",
  CODE: "`",
};

export const quoteOf = (markdown) =>
  markdown
    .trim()
    .split(/\r?\n/)
    .map((line) => `> ${line}`.trimEnd())
    .join("\n");

export function rangeToMarkdown(range) {
  const content = range.cloneContents();
  const { commonAncestorContainer: node } = range;
  const parent = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
  // A selection inside code comes without the element that says it is code.
  if (parent.closest?.("pre")) return codeBlock(content.textContent);
  if (parent.closest?.("code")) return `\`${content.textContent}\``;
  return childrenToMarkdown(content)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const childrenToMarkdown = (node) =>
  [...node.childNodes].map(nodeToMarkdown).join("");
function nodeToMarkdown(node) {
  if (node.nodeType === Node.TEXT_NODE)
    return node.textContent.replace(/\s+/g, " ");
  const tag = node.nodeName;
  if (tag === "STYLE") return "";
  if (tag === "BR") return "\n";
  if (tag === "PRE") return codeBlock(node.textContent);
  if (tag === "IMG") return node.alt;
  const inner = childrenToMarkdown(node);
  if (tag === "LI") return `\n- ${inner.trim()}`;
  if (tag === "TR")
    return `\n${[...node.children]
      .map((cell) => childrenToMarkdown(cell).trim())
      .join(" | ")}`;
  if (tag === "A") return linkToMarkdown(node, inner);
  if (BLOCKS.has(tag)) return `\n\n${inner.trim()}\n\n`;
  const mark = TAG2MARK[tag];
  return mark && inner.trim() ? mark + inner + mark : inner;
}
// GitHub links #123 and @name by itself.
const linkToMarkdown = (link, text) =>
  !text.trim() || /^[#@]/.test(text) || text === link.href
    ? text
    : `[${text}](${link.href})`;
const codeBlock = (code) => `\n\n\`\`\`\n${code.trimEnd()}\n\`\`\`\n\n`;
