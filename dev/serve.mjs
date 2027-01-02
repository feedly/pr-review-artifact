// Serves page/ on localhost with dev/mock.js injected and the recorded fixtures, to try a change without the desktop app.
// Usage: node dev/serve.mjs [port] [fixtures dir]   (defaults: 8765, ~/.cache/github-prs-mcp/fixtures)
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { getFileText } from "../server/github/file-text.mjs";
import { getImageDataUri } from "../server/github/images.mjs";
import { searchPullRequests } from "../server/tools/pull-list.mjs";

const DEV_DIR = dirname(fileURLToPath(import.meta.url));
const PAGE_DIR = join(DEV_DIR, "..", "page");
const EXTENSION2TYPE = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
};

serveMockedPage(
  Number(process.argv[2] || 8765),
  process.argv[3] || join(homedir(), ".cache", "github-prs-mcp", "fixtures")
);

function serveMockedPage(port, fixturesDir) {
  createServer(async (request, response) => {
    const path = normalize(
      decodeURIComponent(new URL(request.url, "http://localhost").pathname)
    );
    if (request.method === "POST" && path === "/render_markdown") {
      await answerRenderedMarkdown(request, response);
      return;
    }
    if (request.method === "POST" && path === "/get_image") {
      await answerImage(request, response);
      return;
    }
    if (request.method === "POST" && path === "/file_text") {
      await answerFileText(request, response);
      return;
    }
    if (request.method === "POST" && path === "/search_pulls") {
      await answerSearch(request, response);
      return;
    }
    // A fixture that wasn't recorded answers 204, not 404, so prefetches of other PRs don't fill the console with errors.
    if (
      path.startsWith("/fixtures/") &&
      !existsSync(join(fixturesDir, path.slice("/fixtures/".length)))
    ) {
      response.writeHead(204).end();
      return;
    }
    try {
      const body = await readServed(path, fixturesDir);
      response.writeHead(200, {
        "content-type":
          EXTENSION2TYPE[extname(path) || ".html"] ?? "text/plain",
      });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  }).listen(port, "127.0.0.1", () =>
    console.log(
      `PR review page with mocked github-prs: http://localhost:${port}/#notifications`
    )
  );
}

async function answerRenderedMarkdown(request, response) {
  const { repo, text } = JSON.parse((await request.toArray()).join(""));
  const gh = execFile(
    process.env.GH_BIN || "gh",
    ["api", "-X", "POST", "markdown", "--input", "-"],
    { maxBuffer: 64 * 1024 * 1024 },
    (error, html) => {
      response.writeHead(error ? 502 : 200, {
        "content-type": "application/json",
      });
      response.end(JSON.stringify({ html }));
    }
  );
  gh.stdin.end(JSON.stringify({ text, mode: "gfm", context: repo }));
}

async function answerImage(request, response) {
  const { url } = JSON.parse((await request.toArray()).join(""));
  try {
    const data_uri = await getImageDataUri(url);
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ data_uri }));
  } catch (error) {
    response.writeHead(502).end(error.message);
  }
}

// The repository has to be a followed one, as in the app.
async function answerSearch(request, response) {
  const args = JSON.parse((await request.toArray()).join(""));
  try {
    const page = await searchPullRequests(args);
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify(page));
  } catch (error) {
    response.writeHead(502).end(error.message);
  }
}

async function answerFileText(request, response) {
  const { repo, file, head_sha } = JSON.parse(
    (await request.toArray()).join("")
  );
  try {
    const file_text = await getFileText(repo, file, head_sha);
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ file_text }));
  } catch (error) {
    response.writeHead(502).end(error.message);
  }
}

async function readServed(path, fixturesDir) {
  if (path.startsWith("/fixtures/"))
    return readFile(join(fixturesDir, path.slice("/fixtures/".length)));
  if (path === "/dev/mock.js") return readFile(join(DEV_DIR, "mock.js"));
  if (path !== "/" && path !== "/index.html")
    return readFile(join(PAGE_DIR, path));
  const html = await readFile(join(PAGE_DIR, "index.html"), "utf8");
  return html.replace(
    "<script",
    '<script src="/dev/mock.js"></script>\n<script'
  );
}
