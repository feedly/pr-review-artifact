// Images pasted, dropped or picked in a comment box: uploaded right away, as on GitHub, then written as Markdown.
import { SERVER } from "./config.js";
import { errorText } from "./actions.js";
import { currentDetail, draftKey, st } from "./state.js";
import { payloadOf, store } from "./util.js";
import {
  REVIEW_BOX,
  findBox,
  insertText,
  textareaOf,
} from "./views/comment-box.js";
import { rememberImage } from "./views/images.js";
import { toast } from "./views/toast.js";

// The app refuses calls over 4 MB, and base64 makes an image a third larger.
const CALL_MAX_BYTES = 2_900_000;
const SMALLER = { type: "image/webp", quality: 0.92 };
const IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/svg+xml",
];
const SENDING_BUTTONS =
  "[data-review],[data-act=reply],[data-act=comment-now],[data-act=comment-later],[data-act=save-edit],[data-act=polish]";

const uploading = new Set(); // the texts that stand for the images on their way
let uploadCount = 0;

export function listenToImages() {
  document.addEventListener("paste", (e) => {
    // Office apps copy a picture of the text along with it.
    if (e.clipboardData.types.includes("text/plain")) return;
    takeImages(e, e.clipboardData);
  });
  document.addEventListener("dragover", (e) => {
    if (boxUnder(e) && e.dataTransfer.types.includes("Files"))
      e.preventDefault();
  });
  document.addEventListener("drop", (e) => takeImages(e, e.dataTransfer));
}

export function pickImages(button) {
  const input = document.createElement("input");
  Object.assign(input, {
    type: "file",
    multiple: true,
    accept: IMAGE_TYPES.join(),
  });
  input.addEventListener("change", () =>
    addImages(textareaOf(button), [...input.files])
  );
  input.click();
}

// A comment sent before its image is there would keep the text that stands for it.
export function isWaitingForImage(button) {
  if (!uploading.size || !button.matches(SENDING_BUTTONS)) return false;
  toast("Wait for the image to finish uploading.");
  return true;
}

const boxUnder = (e) => e.target.closest?.(".cp-box");
function takeImages(e, { files }) {
  const box = boxUnder(e);
  if (!box || !files.length) return;
  e.preventDefault();
  addImages(textareaOf(box), [...files]);
}

function addImages(textarea, files) {
  const images = files.filter(({ type }) => IMAGE_TYPES.includes(type));
  if (images.length < files.length)
    toast("Only PNG, JPEG, GIF, WebP and SVG images can be added here.");
  textarea.focus({ preventScroll: true });
  for (const image of images) addImage(textarea, image);
}
async function addImage(textarea, image) {
  const { repo } = currentDetail();
  const draft = draftOf(textarea);
  const alt = image.name.replace(/\.\w+$/, "").replace(/[[\]\\\n]/g, " ");
  const marker = `![Uploading ${alt} (${++uploadCount})…]()`;
  uploading.add(marker);
  insertText(`${marker}\n`);
  try {
    const dataUri = await readDataUri(await fitInCall(image));
    const url = await upload(repo, image.name, dataUri);
    rememberImage(url, dataUri);
    replaceInDraft(draft, marker, `![${alt || "image"}](${url})`);
  } catch (e) {
    replaceInDraft(draft, `${marker}\n`, "");
    toast(e.isTooLarge ? e.message : errorText(e, "upload the image"));
  } finally {
    uploading.delete(marker);
  }
}
async function upload(repo, name, dataUri) {
  const res = await st.mcp.callTool(SERVER, "upload_image", {
    repo,
    name,
    base64: dataUri.slice(dataUri.indexOf(",") + 1),
  });
  return payloadOf(res).url;
}

async function fitInCall(image) {
  if (image.size <= CALL_MAX_BYTES) return image;
  const smaller = /gif|svg/.test(image.type) ? null : await reencode(image);
  if (smaller?.size <= CALL_MAX_BYTES) return smaller;
  throw Object.assign(new Error("This image is too large: 2.9 MB at most."), {
    isTooLarge: true,
  });
}
// Same width and height, in a format that takes much less room.
async function reencode(image) {
  const bitmap = await createImageBitmap(image);
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  canvas.getContext("2d").drawImage(bitmap, 0, 0);
  return canvas.convertToBlob(SMALLER);
}
const readDataUri = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

// Where the text is kept: the review's is saved by pull request, and another one may be open by the end of the upload.
const draftOf = (textarea) => ({
  key: textarea.closest(".cp-box").dataset.box,
  reviewKey: draftKey("review"),
});
function replaceInDraft({ key, reviewKey }, before, after) {
  const textarea = findBox(key)?.querySelector("textarea");
  const start = textarea ? textarea.value.indexOf(before) : -1;
  if (start >= 0) {
    textarea.setRangeText(after, start, start + before.length, "preserve");
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
  } else if (key === REVIEW_BOX) {
    store.set(
      reviewKey,
      store.get(reviewKey, "").replace(before, () => after)
    );
  } else if (st.texts[key]) {
    st.texts[key] = st.texts[key].replace(before, () => after);
  }
}
