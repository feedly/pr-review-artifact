// Syntax colors from GitHub's own highlighter, through its Markdown API, so that they are the same as on GitHub.
import {
  HIGHLIGHT_BATCH_MAX_CHARS,
  IMMUTABLE_CACHE,
  SERVER,
} from "./config.js";
import { esc, payloadOf } from "./util.js";
import { repoOf, st } from "./state.js";

const EXT2LANG = {
  py: "python",
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  jsx: "jsx",
  ts: "typescript",
  tsx: "tsx",
  java: "java",
  kt: "kotlin",
  kts: "kotlin",
  go: "go",
  rs: "rust",
  sql: "sql",
  yaml: "yaml",
  yml: "yaml",
  json: "json",
  md: "markdown",
  sh: "shell",
  bash: "shell",
  html: "html",
  xml: "xml",
  svg: "svg",
  vue: "vue",
  css: "css",
  scss: "scss",
  less: "less",
  toml: "toml",
  ini: "ini",
  cfg: "ini",
  groovy: "groovy",
  gradle: "gradle",
  swift: "swift",
  rb: "ruby",
  php: "php",
  c: "c",
  h: "c",
  cpp: "cpp",
  cs: "csharp",
  scala: "scala",
  lua: "lua",
  r: "r",
  proto: "protobuf",
  tf: "hcl",
  graphql: "graphql",
  j2: "jinja",
};
const NAME2LANG = {
  Dockerfile: "dockerfile",
  Makefile: "makefile",
  Jenkinsfile: "groovy",
};
const GITHUB_CLASSES = /^pl-[\w-]+( pl-[\w-]+)*$/;

const key2id = new Map();
const key2code = new Map(); // the HTML of each row by its index, or null while GitHub is asked
const row2html = new WeakMap(); // so that a row keeps its colors when others show around it
let queue = [];

export function codeId(f) {
  const key = keyOf(f);
  if (!key2id.has(key)) key2id.set(key, key2id.size);
  return key2id.get(key);
}
const keyOf = (f) => `${f.path}\0${f.patch}`;

// Only the colors known so far when they aren't all there yet: `onReady` gets them later, or never when GitHub doesn't answer.
export function highlightRows(f, rows, onReady) {
  const key = keyOf(f);
  if (key2code.get(key)) return key2code.get(key);
  const lang = langOf(f.path);
  if (key2code.has(key) || !lang || !st.mcp || st.hostDown)
    return knownColors(rows);
  key2code.set(key, null);
  queue.push({ key, rows, blocks: blocksOf(rows, lang), onReady });
  // The files drawn together are asked for together.
  if (queue.length === 1) setTimeout(flushQueue);
  return knownColors(rows);
}
const knownColors = (rows) =>
  new Map(
    rows.flatMap((row, k) =>
      row2html.has(row) ? [[k, row2html.get(row)]] : []
    )
  );
function langOf(path) {
  const name = path.split("/").pop();
  return (
    NAME2LANG[name] ||
    EXT2LANG[(name.match(/\.([^.]+)$/) || [])[1]?.toLowerCase()]
  );
}

// Each hunk is colored alone, in its new and old versions, so an unclosed string doesn't spill on the next hunk.
function blocksOf(rows, lang) {
  const hunks = [];
  rows.forEach((row, k) => {
    if (row.t === "h" || !hunks.length) hunks.push([]);
    if (row.t !== "h") hunks.at(-1).push(k);
  });
  const block = (indexes) => ({
    lang,
    indexes,
    texts: indexes.map((k) => rows[k].text),
  });
  return hunks
    .flatMap((hunk) => [
      block(hunk.filter((k) => rows[k].t !== "r")),
      ...(hunk.some((k) => rows[k].t === "r")
        ? [block(hunk.filter((k) => rows[k].t !== "a"))]
        : []),
    ])
    .filter(({ texts }) => texts.some((text) => text.trim()));
}

function flushQueue() {
  const files = queue;
  queue = [];
  let batch = [];
  let size = 0;
  for (const file of files) {
    const chars = file.blocks
      .flatMap(({ texts }) => texts)
      .reduce((total, text) => total + text.length + 1, 0);
    if (batch.length && size + chars > HIGHLIGHT_BATCH_MAX_CHARS) {
      highlightFiles(batch);
      batch = [];
      size = 0;
    }
    batch.push(file);
    size += chars;
  }
  highlightFiles(batch);
}
async function highlightFiles(files) {
  try {
    const blocks = files.flatMap((file) => file.blocks);
    const highlighted = blocks.length ? await askGithub(blocks) : [];
    for (const { key, rows, blocks, onReady } of files) {
      const code = new Map(blocks.flatMap(() => [...highlighted.shift()]));
      key2code.set(key, code);
      for (const [k, html] of code) row2html.set(rows[k], html);
      onReady(code);
    }
  } catch {
    // The code stays readable without colors, and the next render asks again.
    for (const { key } of files) if (!key2code.get(key)) key2code.delete(key);
  }
}
async function askGithub(blocks) {
  const result = await st.mcp.callTool(
    SERVER,
    "render_markdown",
    {
      repo: repoOf(st.repoKey).repo,
      text: blocks.map(fenced).join("\n\n"),
    },
    { cache: IMMUTABLE_CACHE }
  );
  const { body } = new DOMParser().parseFromString(
    payloadOf(result).html,
    "text/html"
  );
  if (body.children.length !== blocks.length)
    throw new Error("Not one answer per block");
  return blocks.map((block, j) => rowsHtml(block, body.children[j]));
}
function fenced({ lang, texts }) {
  const code = texts.join("\n");
  const longestRun = Math.max(
    2,
    ...(code.match(/`+/g) ?? []).map((run) => run.length)
  );
  const fence = "`".repeat(longestRun + 1);
  return `${fence}${lang}\n${code}\n${fence}`;
}
// GitHub drops the blank lines at the start. A line that isn't exactly the row's text is left without colors.
function rowsHtml({ indexes, texts }, element) {
  const plain = element.textContent.split("\n");
  const html = linesHtml(element);
  const start = texts.indexOf(plain[0]);
  const row2html = new Map();
  if (start < 0) return row2html;
  for (let j = 0; start + j < texts.length; j++)
    if (plain[j] === texts[start + j])
      row2html.set(indexes[start + j], html[j]);
  return row2html;
}
// Built again from the text and GitHub's class names only. A span over several lines (a docstring) is cut at each line.
function linesHtml(element) {
  const lines = [""];
  const read = (node, classes) => {
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE)
        child.data.split("\n").forEach((text, j) => {
          if (j) lines.push("");
          if (text)
            lines[lines.length - 1] += classes.reduceRight(
              (html, name) => `<span class="${name}">${html}</span>`,
              esc(text)
            );
        });
      else
        read(
          child,
          GITHUB_CLASSES.test(child.className)
            ? [...classes, child.className]
            : classes
        );
    }
  };
  read(element, []);
  return lines;
}
