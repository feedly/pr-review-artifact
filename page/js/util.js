export const $ = (id) => document.getElementById(id);
export const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[
        c
      ])
  );
// The link router sends pull request links back here (install-links.sh), except those with this mark, which GitHub ignores.
const STAY_ON_GITHUB = ["on", "github"];
const PULL_URL_PATTERN = /^https:\/\/github\.com\/[^/]+\/[^/]+\/pull\/\d+/;
export function safeUrl(u) {
  if (typeof u !== "string" || !u.startsWith("https://")) return "#";
  if (!PULL_URL_PATTERN.test(u)) return u;
  const url = new URL(u);
  url.searchParams.set(...STAY_ON_GITHUB);
  return url.href;
}
export const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem("prr:" + k);
      return v == null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem("prr:" + k, JSON.stringify(v));
    } catch {}
  },
  del(k) {
    try {
      localStorage.removeItem("prr:" + k);
    } catch {}
  },
};

export function ago(iso) {
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 60) return "just now";
  const units = [
    [60, "minute"],
    [3600, "hour"],
    [86400, "day"],
    [2592000, "month"],
    [31536000, "year"],
  ];
  let [d, u] = units[0];
  for (const [sec, name] of units) if (s >= sec) [d, u] = [sec, name];
  const n = Math.floor(s / d);
  return `${n} ${u}${n > 1 ? "s" : ""} ago`;
}
export function payloadOf(result) {
  const p = result.payload;
  return typeof p === "string" ? JSON.parse(p) : p;
}
export function plainText(html) {
  return (
    new DOMParser().parseFromString(html || "", "text/html").body.textContent ||
    ""
  )
    .replace(/\s+/g, " ")
    .trim();
}

// Runs a render that rebuilds the box being typed in, then puts the cursor back where it was.
export function keepingFocus(render) {
  const { id, dataset, selectionStart, selectionEnd } =
    document.activeElement ?? {};
  const selector = dataset?.notifSelect
    ? `[data-notif-select="${CSS.escape(dataset.notifSelect)}"]`
    : dataset?.draft
    ? `[data-draft="${CSS.escape(dataset.draft)}"]`
    : dataset?.groupField
    ? `#${id}`
    : ["q", "review-text", "tree-filter", "repo-typed"].includes(id)
    ? `#${id}`
    : null;
  render();
  const box = selector && document.querySelector(selector);
  if (!box || box === document.activeElement) return;
  box.focus({ preventScroll: true });
  if (box.setSelectionRange && box.type !== "checkbox")
    box.setSelectionRange(selectionStart, selectionEnd);
}
