import { listenToColumnResizing } from "./views/column-width.js";
import { REASON2TEXT } from "./config.js";
import {
  checkClipboard,
  followOpenedLinks,
  loadOlderPulls,
  readCurrentPull,
  watchCurrent,
} from "./data.js";
import {
  DETAIL_ACTIONS,
  closeReactionPicker,
  setMergeStep,
} from "./detail-actions.js";
import {
  REPO_ACTIONS,
  addTypedRepo,
  toggleRepoEditor,
} from "./repo-actions.js";
import { GROUP_ACTIONS, editGroupField } from "./group-actions.js";
import { isWaitingForImage, listenToImages } from "./image-upload.js";
import { listenToEmojiNames } from "./emoji-complete.js";
import { SUGGESTION_ACTIONS } from "./suggestion-actions.js";
import { COMMENT_ACTIONS, closeCommentMenu } from "./comment-actions.js";
import { listenToLineSelection, openComposerAtRow } from "./line-selection.js";
import { $, store } from "./util.js";
import {
  currentDetail,
  draftKey,
  isUnread,
  listKey,
  notificationById,
  repoOf,
  st,
  supportedSearch,
} from "./state.js";
import { reloadShown } from "./live.js";
import { loadMoreFound, searchPulls } from "./search.js";
import { refreshPolished } from "./polish.js";
import { openFromNotification, openPr, readHash } from "./router.js";
import {
  approve,
  askClaude,
  markAllDone,
  markAllRead,
  markDone,
  markRead,
  review,
  unsubscribeAll,
} from "./actions.js";
import { toast } from "./views/toast.js";
import { renderTop } from "./views/top-bar.js";
import { renderList, visiblePulls } from "./views/pull-list.js";
import {
  renderNotifications,
  selectedNotifications,
  visibleNotifications,
} from "./views/notifications.js";
import { toggleStick } from "./views/sticky-description.js";
import { renderDetail } from "./views/pull-detail.js";
import { toggleAll, toggleFile } from "./views/diff.js";
import { renderTree } from "./views/file-tree.js";
import { render } from "./views/render.js";

const SELECTION2ACTION = {
  done: markAllDone,
  read: markAllRead,
  unsubscribe: unsubscribeAll,
};
const ACTIONS = {
  ...DETAIL_ACTIONS,
  ...COMMENT_ACTIONS,
  ...SUGGESTION_ACTIONS,
  ...REPO_ACTIONS,
  ...GROUP_ACTIONS,
};

export function listenToPageEvents() {
  document.addEventListener("click", async (e) => {
    if (!e.target.closest("#comment-menu,[data-act=comment-menu]"))
      closeCommentMenu();
    if (e.target.closest("#stick-head,#stick-fold")) {
      toggleStick();
      return;
    }
    if (st.mergeStep?.name === "menu" && !e.target.closest(".split"))
      setMergeStep(null);
    if (st.reactionPicker && !e.target.closest("[data-reacts]"))
      closeReactionPicker();
    if (st.stickOpen && !e.target.closest("#stick")) {
      toggleStick();
    }
    const t = e.target.closest("button,a,[data-file]");
    if (!t) {
      openRowUnder(e);
      return;
    }
    if (isWaitingForImage(t)) return;
    if (t.dataset.act) {
      if (t.closest("#comment-menu")) closeCommentMenu();
      ACTIONS[t.dataset.act](t);
      return;
    }
    if (t.dataset.listState) {
      st.listState = t.dataset.listState;
      store.set("list-state", st.listState);
      watchCurrent();
      render();
      return;
    }
    if (t.dataset.density) {
      st.density = t.dataset.density;
      store.set("density", st.density);
      renderList();
      return;
    }
    if (t.id === "load-older") {
      supportedSearch() ? loadMoreFound() : loadOlderPulls();
      return;
    }
    if (t.hasAttribute("data-ask")) {
      askClaude(currentDetail());
      return;
    }
    if (t.dataset.repo) {
      st.repoKey = t.dataset.repo;
      store.set("repo", st.repoKey);
      st.query = "";
      if (location.hash === "#" + st.repoKey) readHash();
      else location.hash = st.repoKey;
      return;
    }
    if (t.id === "notif-tab") {
      st.query = "";
      if (location.hash === "#notifications") readHash();
      else location.hash = "notifications";
      return;
    }
    if (t.dataset.notif) {
      const n = notificationById(t.dataset.notif);
      if (n && openFromNotification(n)) e.preventDefault();
      renderTop();
      return;
    }
    if (t.dataset.notifRead) {
      const n = notificationById(t.dataset.notifRead);
      if (n) markRead(n);
      return;
    }
    if (t.dataset.notifDone) {
      const n = notificationById(t.dataset.notifDone);
      if (n) markDone(n);
      return;
    }
    if (t.dataset.selection) {
      const selected = selectedNotifications();
      st.selectedNotifs.clear();
      SELECTION2ACTION[t.dataset.selection](selected);
      render();
      return;
    }
    if (t.dataset.notifFilter) {
      st.notifFilter = t.dataset.notifFilter;
      store.set("notif-filter", st.notifFilter);
      renderNotifications();
      return;
    }
    if (t.dataset.notifRepo) {
      st.notifRepo = t.dataset.notifRepo;
      store.set("notif-repo", st.notifRepo);
      renderNotifications();
      return;
    }
    if (t.id === "reload") {
      reloadShown();
      return;
    }
    if (t.dataset.filter) {
      st.filter = t.dataset.filter;
      store.set("filter", st.filter);
      searchPulls();
      renderList();
      return;
    }
    if (t.dataset.open) {
      e.preventDefault();
      openPr(+t.dataset.open);
      return;
    }
    if (t.dataset.approveAsk) {
      st.confirmApprove = `${repoOf(st.repoKey).repo}#${t.dataset.approveAsk}`;
      renderList();
      return;
    }
    if (t.hasAttribute("data-approve-cancel")) {
      st.confirmApprove = null;
      renderList();
      return;
    }
    if (t.dataset.approve) {
      st.confirmApprove = null;
      approve(repoOf(st.repoKey).repo, +t.dataset.approve);
      return;
    }
    if (t.dataset.file != null && !e.target.closest("a")) {
      toggleFile(+t.dataset.file);
      return;
    }
    if (t.id === "toggle-all") {
      toggleAll();
      return;
    }
    if (t.dataset.line) {
      // A mouse press on it was already handled, as a drag of one line or more.
      if (e.pointerType === "mouse" || e.pointerType === "pen") return;
      openComposerAtRow(...t.dataset.line.split(":").map(Number));
      return;
    }
    if (t.dataset.unpend) {
      st.pending = st.pending.filter((p) => p.id !== t.dataset.unpend);
      store.set(draftKey("inline"), st.pending);
      renderDetail();
      return;
    }
    if (t.dataset.review) {
      const d = currentDetail();
      const body = $("review-text").value.trim();
      if (t.dataset.review !== "APPROVE" && !body && !st.pending.length) {
        toast("Write a comment first.");
        $("review-text").focus();
        return;
      }
      const comments = st.pending.map(({ id, ...comment }) => comment);
      const ok = await review(
        d.repo,
        d.number,
        t.dataset.review,
        body,
        comments
      );
      if (ok) {
        st.pending = [];
        st.reviewOpen = false;
        store.del(draftKey("inline"));
        store.del(draftKey("review"));
        const rt = $("review-text");
        if (rt) rt.value = "";
        renderDetail();
      }
      return;
    }
  });
  // Keeps the focus in the reply: an empty one folds without it, and moves the button away before the click.
  document.addEventListener("mousedown", (e) => {
    if (e.target.closest(".tf-btns")) e.preventDefault();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && st.reviewOpen && e.target.closest("#rb"))
      DETAIL_ACTIONS["toggle-review"]();
    if (e.key === "Escape") closeCommentMenu();
    if (e.key === "Escape" && st.repoEditor.open) toggleRepoEditor();
    if (e.key === "Enter" && e.target.id === "repo-typed") addTypedRepo();
    if (e.key === "Escape" && st.stickOpen) toggleStick();
    if (e.key === "Escape" && st.reactionPicker) closeReactionPicker();
    if (e.key === "Escape" && st.mergeStep) setMergeStep(null);
    if (e.key === "Escape" && st.confirmApprove) {
      st.confirmApprove = null;
      renderList();
    }
    if ((e.key === "Enter" || e.key === " ") && e.target.id === "stick-head") {
      e.preventDefault();
      toggleStick();
    }
    if (
      (e.key === "Enter" || e.key === " ") &&
      e.target.dataset?.file != null
    ) {
      e.preventDefault();
      toggleFile(+e.target.dataset.file);
    }
    if (
      e.key === "Enter" &&
      (e.metaKey || e.ctrlKey) &&
      e.target.id === "review-text"
    )
      document
        .querySelector("#rb [data-review=APPROVE],#rb [data-review=COMMENT]")
        ?.click();
    if (
      e.key === "Enter" &&
      (e.metaKey || e.ctrlKey) &&
      e.target.dataset?.draft
    )
      e.target
        .closest(".sg-form,.editor,.composer,.thread")
        .querySelector(
          "[data-act=apply-now],[data-act=save-edit],[data-act=comment-later],[data-act=reply]"
        )
        .click();
  });
  document.addEventListener("input", (e) => {
    if (e.target.dataset.draft)
      st.texts[e.target.dataset.draft] = e.target.value;
    if (e.target.dataset.groupField) editGroupField(e.target);
    if (e.target.id === "repo-typed") st.repoEditor.typed = e.target.value;
    if (e.target.id === "tree-filter") {
      st.treeFilter = e.target.value;
      renderTree(currentDetail());
    }
    if (e.target.id === "q") {
      st.query = e.target.value;
      if (st.section === "notifications") renderNotifications();
      else {
        searchPulls();
        renderList();
      }
    }
    if (e.target.id === "review-text" && st.view)
      store.set(draftKey("review"), e.target.value);
  });
  document.addEventListener("change", (e) => {
    if (e.target.dataset.notifSelect) selectNotification(e.target);
  });
  listenToLineSelection();
  listenToColumnResizing();
  listenToEmojiNames();
  listenToImages();
  addEventListener("scroll", closeCommentMenu, { passive: true });
  addEventListener("hashchange", readHash);
  addEventListener("focus", checkClipboard);
  addEventListener("focus", refreshPolished);
  document.addEventListener("pointermove", checkClipboard, { passive: true });
  document.addEventListener("visibilitychange", () => {
    checkClipboard();
    if (st.reposLoaded) followOpenedLinks();
    readCurrentPull();
  });
  addEventListener("claude:export", (e) => {
    if (st.section === "notifications" && !st.view) {
      const nd = st.notifs.data;
      if (nd)
        e.detail.setRows(
          ".list",
          visibleNotifications(nd).map((n) => ({
            Repository: n.repo,
            Title: n.title,
            Number: n.number ? "#" + n.number : "",
            Reason: REASON2TEXT[n.reason] ?? n.reason,
            Unread: isUnread(n) ? "yes" : "no",
            Updated: n.updated_at,
            Link: n.url,
          }))
        );
      return;
    }
    const data = st.lists[listKey(repoOf(st.repoKey).repo)]?.data;
    if (data)
      e.detail.setRows(
        ".list",
        visiblePulls(data).map((p) => ({
          Number: "#" + p.number,
          Title: p.title,
          Author: p.author,
          Opened: p.created_at,
          Review: p.review_decision || "",
          Link: p.url,
        }))
      );
  });
  setInterval(renderTop, 30000);
}
// A notification's link covers its row, except where a tooltip shows: a click there opens it too.
function openRowUnder(e) {
  if (e.target.closest(".pick")) return;
  e.target.closest(".nrow")?.querySelector("[data-notif]").click();
}
function selectNotification(box) {
  const ids =
    box.dataset.notifSelect === "all"
      ? visibleNotifications(st.notifs.data).map((n) => n.id)
      : [box.dataset.notifSelect];
  for (const id of ids)
    box.checked ? st.selectedNotifs.add(id) : st.selectedNotifs.delete(id);
  renderNotifications();
}
