import { ago, esc, safeUrl } from "../util.js";
import { st } from "../state.js";
import { rangeText } from "../patch.js";
import { avatar, polishButton } from "./components.js";
import {
  commentBody,
  commentMenuButton,
  editorHtml,
  isEditing,
} from "./comment-body.js";
import { commentBox } from "./comment-box.js";
import { icon } from "./icons.js";
import { reactions } from "./reactions.js";

export const botTag = (item) =>
  item.is_bot ? `<span class="bot">Bot</span>` : "";

// `place` tells apart the two copies of a thread, in the timeline and in the diff.
export function threadHtml(t, place) {
  if (t.resolved && !st.openThreads.has(t.id)) return resolvedLine(t);
  return `<div class="thread" data-thread="${esc(t.id)}">${
    t.resolved ? resolvedLine(t) : ""
  }${t.comments.map((c) => commentHtml(c, place)).join("")}${threadFooter(
    t,
    place
  )}</div>`;
}

export function pendingHtml(p) {
  const range = rangeText(p);
  return `<div class="thread pending-c"><div class="tc"><div class="h"><span class="pend">Pending</span> · part of your review${
    p.start_line ? ` · ${range}` : ""
  } <button class="small end" data-act="edit-pending" data-pending="${esc(
    p.id
  )}">Edit</button><button data-unpend="${esc(
    p.id
  )}" class="small">Remove</button></div>${
    isEditing(p.id, "pending")
      ? editorHtml(p.id)
      : `<div class="raw">${esc(p.body)}</div>`
  }</div></div>`;
}

function resolvedLine(t) {
  const open = st.openThreads.has(t.id);
  const by = t.resolved_by ? ` by ${esc(t.resolved_by)}` : "";
  return `<div class="resolved" data-thread="${esc(t.id)}">${icon(
    "check"
  )}<span>${esc(t.comments[0]?.author)}'s conversation, resolved${by}</span>${
    t.id
      ? `<button class="small end" data-act="show-resolved">${
          open ? "Hide" : "Show"
        }</button>`
      : ""
  }</div>`;
}

function commentHtml(c, place) {
  return `<div class="tc"><div class="h">${avatar(c.author, "s")}<b>${esc(
    c.author
  )}</b>${botTag(c)} ${
    c.url
      ? `<a class="when-l" href="${esc(
          safeUrl(c.url)
        )}" title="Open on GitHub">${ago(c.at)}</a>`
      : ago(c.at)
  }${commentMenuButton(c, place)}</div>${commentBody(c, place)}${reactions(
    c
  )}</div>`;
}

function threadFooter(t, place) {
  if (!t.id || !st.mcp || st.hostDown) return "";
  const key = `reply:${place}:${t.id}`;
  const text = st.texts[key] ?? "";
  const busy = st.busy.has(key);
  const reply = t.can_reply
    ? commentBox({
        key,
        text,
        attributes: `class="reply" rows="1" data-draft="${esc(
          key
        )}" placeholder="Reply…" aria-label="Reply"`,
        suggestFor: t,
      })
    : "";
  const resolve = t.can_resolve
    ? `<button data-act="resolve-thread">${
        t.resolved ? "Unresolve" : "Resolve"
      }${place === "panel" ? "" : " conversation"}</button>`
    : "";
  return `<div class="tf">${reply}<div class="tf-btns">${resolve}${
    t.can_reply
      ? `${polishButton("reply")}<button class="primary" data-act="reply" ${
          busy ? "disabled" : ""
        }>${busy ? "Sending…" : "Reply"}</button>`
      : ""
  }</div></div>`;
}
