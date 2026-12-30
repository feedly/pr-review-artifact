import { st } from "../state.js";
import { renderClipboard } from "./clipboard.js";
import { renderTop } from "./top-bar.js";
import { renderList } from "./pull-list.js";
import { renderNotifications } from "./notifications.js";
import { hideStick } from "./sticky-description.js";
import { renderCommentsPanel } from "./comments-panel.js";
import { renderDetail } from "./pull-detail.js";
import { renderRepoEditor } from "./repo-editor.js";

export function render() {
  renderClipboard();
  renderTop();
  renderRepoEditor();
  renderCommentsPanel();
  if (st.view) renderDetail();
  else if (st.section === "notifications") {
    hideStick();
    renderNotifications();
  } else {
    hideStick();
    renderList();
  }
}
