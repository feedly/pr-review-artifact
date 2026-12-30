import { $, esc, plainText, safeUrl } from "../util.js";
import { currentDetail, st } from "../state.js";
import { avatar, backLink, mountHtml } from "./components.js";
import { claudeChatSlot } from "./claude-chat.js";
import { shortVerdict } from "./reviewers.js";

let descObserver = null;
// The bars below stick right under this one, whose height changes with the width of the page.
const heightObserver = new ResizeObserver(followStickHeight);
heightObserver.observe($("stick"));
function followStickHeight() {
  // Open, the description covers the files instead of pushing them.
  if (st.stickOpen) return;
  const { height } = $("stick").getBoundingClientRect();
  document.documentElement.style.setProperty("--stick-height", `${height}px`);
}
function renderStick(d) {
  const stick = $("stick");
  stick.innerHTML = `<div class="stick-in"><div class="stick-main"><div class="stick-bar">${backLink()}${shortVerdict(
    d
  )}${claudeChatSlot(d, "text")}<a href="${esc(
    safeUrl(d.url)
  )}">Open on GitHub ↗</a></div><div class="stick-head" id="stick-head" role="button" tabindex="0" aria-expanded="${
    st.stickOpen
  }" title="${st.stickOpen ? "Hide" : "Show"} the description">
    <div class="t"><span class="caret" aria-hidden="true">▸</span>${avatar(
      d.author,
      "s"
    )}<span class="tt">${esc(d.title)}</span><span class="mut">#${
    d.number
  }</span></div>
    ${
      st.stickOpen
        ? ""
        : `<div class="peek">${
            esc(plainText(d.body_html)) || "No description provided."
          }</div>`
    }</div>
    ${
      st.stickOpen
        ? `<div class="full"><div id="stick-body" data-comment="${esc(
            d.id
          )}" data-place="stick"></div></div><button class="fold" id="stick-fold">▴ Hide description</button>`
        : ""
    }</div></div>`;
  if (st.stickOpen) mountHtml($("stick-body"), d.body_html);
  else followStickHeight();
}
export function watchDescription(d) {
  descObserver?.disconnect();
  const box = $("desc-box"),
    stick = $("stick");
  renderStick(d);
  descObserver = new IntersectionObserver(([entry]) => {
    const show = !entry.isIntersecting && entry.boundingClientRect.top < 0;
    if (stick.hidden === !show) return;
    stick.hidden = !show;
    if (!show) st.stickOpen = false;
    renderStick(d);
  });
  descObserver.observe(box);
}
function rerenderStick() {
  renderStick(currentDetail());
}
export function foldStick() {
  st.stickOpen = false;
  rerenderStick();
}
export function toggleStick() {
  st.stickOpen = !st.stickOpen;
  rerenderStick();
  $("stick-head")?.focus({ preventScroll: true });
}
export function hideStick() {
  descObserver?.disconnect();
  descObserver = null;
  $("stick").hidden = true;
  st.stickOpen = false;
  document.documentElement.style.setProperty("--stick-height", "0px");
}
