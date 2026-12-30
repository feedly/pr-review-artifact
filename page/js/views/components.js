import { REPO_COLOR_COUNT } from "../config.js";
import { esc } from "../util.js";
import { REPOS, st } from "../state.js";
import { icon } from "./icons.js";
import { holdImages, loadHeldImages } from "./images.js";
import { mountSuggestions } from "./suggestion.js";

export function avatar(login, cls = "") {
  const uri = st.avatars[login];
  return uri
    ? `<img class="av ${cls}" src="${esc(uri)}" alt="">`
    : `<span class="av ${cls}" aria-hidden="true"></span>`;
}
export function label(l) {
  const c = /^[0-9a-f]{6}$/i.test(l.color) ? "#" + l.color : "#888";
  return `<span class="lbl" style="color:${c};border-color:${c}66;background:${c}22">${esc(
    l.name
  )}</span>`;
}
export function checks(c) {
  if (!c || !c.total) return "";
  const cls =
    c.state === "SUCCESS"
      ? "ok"
      : c.state === "FAILURE" || c.state === "ERROR"
      ? "bad"
      : "pend";
  const icon = cls === "ok" ? "✓" : cls === "bad" ? "✕" : "●";
  return `<span class="${cls}">${icon} ${c.passed}/${c.total}</span>`;
}
export const REVIEW_VERBS = {
  APPROVED: "approved these changes",
  CHANGES_REQUESTED: "requested changes",
  COMMENTED: "reviewed",
  DISMISSED: "had a review dismissed",
};
const REVIEW_BADGES = {
  APPROVED: ["ok-b", "check"],
  CHANGES_REQUESTED: ["bad-b", "x"],
};
export function reviewBadge(state, cls = "") {
  const [tone, name] = REVIEW_BADGES[state] || ["", "eye"];
  return `<span class="bdg ${tone} ${cls}">${icon(name)}</span>`;
}
export function decision(p) {
  if (p.review_decision === "APPROVED")
    return `<span class="ok">Approved</span>`;
  if (p.review_decision === "CHANGES_REQUESTED")
    return `<span class="bad">Changes requested</span>`;
  if (p.review_decision === "REVIEW_REQUIRED")
    return `<span>Review required</span>`;
  return "";
}
// DOMPurify tests every attribute with it, not only links: any value without a scheme passes, such as a width.
const ALLOWED_VALUES =
  /^(?:https:|data:image\/|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i;
function sanitize(html) {
  if (!window.DOMPurify) {
    const d = new DOMParser().parseFromString(html || "", "text/html");
    return esc(d.body.textContent);
  }
  return DOMPurify.sanitize(html || "", {
    FORBID_TAGS: ["style", "form", "input", "button", "textarea", "select"],
    FORBID_ATTR: ["style", "color", "bgcolor"],
    ALLOWED_URI_REGEXP: ALLOWED_VALUES,
  });
}
const MD_CSS = `:host{display:block;color:var(--ink);font-size:14px;line-height:1.5;overflow-wrap:anywhere}
a{color:var(--link)}p,ul,ol,pre,blockquote,table{margin:0 0 10px}:last-child{margin-bottom:0}
code{font:12px ui-monospace,SFMono-Regular,Menlo,monospace;background:var(--bg2);padding:2px 5px;border-radius:6px}
pre{background:var(--bg2);padding:12px;border-radius:6px;overflow:auto}pre code{padding:0;background:none}
blockquote{color:var(--mut);border-inline-start:3px solid var(--line);padding-inline-start:12px}
table{border-collapse:collapse}td,th{border:1px solid var(--line);padding:4px 10px}img{max-width:100%;height:auto;vertical-align:middle}
img[data-url]{color:var(--mut);background:var(--bg2);border-radius:6px}
.octicon{width:16px;height:16px;fill:currentColor;vertical-align:text-bottom}
.markdown-alert{--tone:var(--link);margin:0 0 10px;padding:4px 14px;border-inline-start:3px solid var(--tone)}
.markdown-alert-title{display:flex;align-items:center;gap:8px;margin-bottom:6px;color:var(--tone);font-weight:600}
.markdown-alert-tip{--tone:var(--green-ink)}.markdown-alert-important{--tone:var(--purple)}
.markdown-alert-warning{--tone:var(--amber)}.markdown-alert-caution{--tone:var(--red)}
.missing{display:inline-flex;align-items:center;gap:6px}
h1,h2,h3{font-size:16px;margin:14px 0 8px}ul,ol{padding-inline-start:22px}
.js-suggested-changes-blob{margin:0 0 10px;border:1px solid var(--line);border-radius:6px;overflow:hidden}
.js-suggested-changes-blob>:first-child{padding:6px 12px;border-bottom:1px solid var(--line);color:var(--mut);font-size:12px}
.js-suggested-changes-blob table{width:100%;margin:0}
td[class*=blob-]{border:0;padding:0 8px;font:12px/20px ui-monospace,SFMono-Regular,Menlo,monospace;vertical-align:top;tab-size:4}
td[class*=blob-code]{white-space:pre-wrap;width:100%;padding-inline-start:28px;position:relative}
td[class*=blob-num]{min-width:36px;text-align:end;white-space:nowrap;overflow-wrap:normal;user-select:none}td[class*=blob-num]::before{content:attr(data-line-number)}
td[class*=blob-code]::before{position:absolute;inset-inline-start:8px;color:var(--mut)}
.blob-code-deletion::before{content:"−"}.blob-code-addition::before{content:"+"}
.blob-code-deletion{background:var(--del)}.blob-num-deletion,.blob-code-deletion .x{background:var(--del-num)}
.blob-code-addition{background:var(--add)}.blob-num-addition,.blob-code-addition .x{background:var(--add-num)}`;
export function mountHtml(el, html) {
  const root = el.shadowRoot || el.attachShadow({ mode: "open" });
  root.innerHTML = `<link rel="stylesheet" href="css/syntax.css"><style>${MD_CSS}</style>`;
  const template = document.createElement("template");
  template.innerHTML = sanitize(html);
  holdImages(template.content);
  const div = document.createElement("div");
  div.append(template.content);
  if (!div.textContent.trim() && !div.querySelector("img"))
    div.innerHTML = `<em style="color:var(--mut)">No description provided.</em>`;
  root.append(div);
  loadHeldImages(div);
}
export function mountAll(root) {
  for (const el of root.querySelectorAll("[data-html]")) {
    mountHtml(el, el.dataset.html);
    mountSuggestions(el);
  }
}
export function setupNotice() {
  if (st.mcp === undefined) return "";
  if (st.mcp && !st.hostDown) return "";
  return `<div class="notice"><b>Not connected to GitHub</b>This page talks to GitHub through the local <code>github-prs</code> MCP server, which only runs inside the Claude desktop app. Open the page there; if it's already open there, check that <code>github-prs</code> is listed in the app's Developer settings, then restart the app. What you see below is the last saved copy.</div>`;
}
// What needs a newer server is hidden from the page, so say why it's missing.
export const outdatedServerNotice = () =>
  `<div class="notice"><b>Quit and reopen the Claude app</b>It is still running an older version of the local <code>github-prs</code> server, so reactions, Viewed, replies and most timeline events are missing here. If this message stays after a restart, run <code>install.sh</code> again.</div>`;
const SIZES = [
  [10, "XS"],
  [50, "S"],
  [200, "M"],
  [800, "L"],
  [Infinity, "XL"],
];
export function sizeOf(p) {
  return SIZES.find(([max]) => p.additions + p.deletions <= max)[1];
}
export function sizeBadge(p) {
  const lines = p.additions + p.deletions;
  const size = sizeOf(p);
  return `<span class="sz sz-${size.toLowerCase()}" title="${lines} changed lines in ${
    p.changed_files
  } files">${size}</span>`;
}
export function diffBars(p) {
  const total = p.additions + p.deletions;
  const green = total ? Math.round((p.additions / total) * 5) : 0;
  const red = total
    ? Math.min(5 - green, Math.round((p.deletions / total) * 5))
    : 0;
  return `<span class="bars" aria-hidden="true">${"<i class=g></i>".repeat(
    green
  )}${"<i class=r></i>".repeat(red)}${"<i></i>".repeat(
    5 - green - red
  )}</span>`;
}
export function repoColor(repo) {
  const index = REPOS.findIndex((r) => r.repo === repo);
  return index < 0 ? "var(--mut)" : `var(--repo-${index % REPO_COLOR_COUNT})`;
}
export function backLink() {
  return st.backTo === "notifications"
    ? `<a class="back" href="#notifications">← Notifications</a>`
    : `<a class="back" href="#${st.view.repoKey}">← All pull requests</a>`;
}

// `place` is one of those js/polish.js knows.
export const polishButton = (place) =>
  `<button class="ask polish" data-act="polish" data-place="${place}" title="Open Claude Code with this draft, its context, and a request to make it clearer and shorter. Nothing is sent until you press Send there.">Polish with Claude ↗</button>`;
