// Images in descriptions and comments. The page can't load any from another site, so the local server reads them.
import { SERVER } from "../config.js";
import { st } from "../state.js";
import { esc, payloadOf } from "../util.js";
import { icon } from "./icons.js";

const NEAR_SCREEN = { rootMargin: "800px" };

const url2dataUri = new Map(); // Every refresh draws the images again: the known ones show at once.
const url2request = new Map();

const nearScreen = new IntersectionObserver((entries) => {
  for (const { isIntersecting, target } of entries) {
    if (!isIntersecting) continue;
    nearScreen.unobserve(target);
    showImage(target);
  }
}, NEAR_SCREEN);

// Before the HTML is in the page: the browser would ask for each image, be refused, and show it broken.
export function holdImages(fragment) {
  for (const source of fragment.querySelectorAll("picture source"))
    source.remove();
  for (const video of fragment.querySelectorAll("video")) linkToVideo(video);
  for (const image of fragment.querySelectorAll("img")) {
    const url = image.getAttribute("src") ?? "";
    image.removeAttribute("srcset");
    if (url.startsWith("data:")) continue;
    if (url2dataUri.has(url)) {
      image.src = url2dataUri.get(url);
      continue;
    }
    image.removeAttribute("src");
    image.dataset.url = url;
  }
}
// One just uploaded from here.
export const rememberImage = (url, dataUri) => url2dataUri.set(url, dataUri);

export function loadHeldImages(root) {
  for (const image of root.querySelectorAll("img[data-url]"))
    nearScreen.observe(image);
}

async function showImage(image) {
  const { url } = image.dataset;
  try {
    image.src = await readImage(url);
    image.removeAttribute("data-url");
  } catch {
    showMissing(image, url);
  }
}
function readImage(url) {
  if (!url2request.has(url)) {
    const request = askImage(url);
    // One that failed is asked again the next time it is drawn.
    request.catch(() => url2request.delete(url));
    url2request.set(url, request);
  }
  return url2request.get(url);
}
async function askImage(url) {
  const { data_uri } = payloadOf(
    await st.mcp.callTool(SERVER, "get_image", { url }, { cache: false })
  );
  if (!/^data:image\//.test(data_uri)) throw new Error("Not an image");
  url2dataUri.set(url, data_uri);
  return data_uri;
}

// GitHub already puts most images in a link to themselves.
function showMissing(image, url) {
  const link = image.closest("a") ? "span" : "a";
  image.outerHTML = `<${link} class="missing" ${
    link === "a" ? `href="${esc(url)}" target="_blank" rel="noopener"` : ""
  }>${icon("image")} ${esc(image.alt || "Image")}</${link}>`;
}
function linkToVideo(video) {
  const url = video.getAttribute("src") ?? "";
  video.outerHTML = `<a class="missing" href="${esc(
    url
  )}" target="_blank" rel="noopener">${icon(
    "image"
  )} Watch the video on GitHub</a>`;
}
