// Stands in for the desktop app's window.claude MCP bridge, answering from the recorded fixtures.
// Write tools succeed without reaching GitHub; every call is kept in window.mockCalls for checks.
window.mockCalls = [];

window.claude = {
  use: async () => ({
    watchTool(server, tool, args, callback) {
      fixtureFor(tool, args).then(
        (payload) => callback({ type: "data", result: { payload } }),
        (error) => callback({ type: "error", error })
      );
      return () => {};
    },
    async callTool(server, tool, args) {
      window.mockCalls.push([tool, args]);
      if (tool === "render_markdown") return { payload: await rendered(args) };
      if (tool === "get_pull_request" && args.file)
        return { payload: await localFile(args) };
      // Set window.mockUploadError to act as a refusal. Nothing is uploaded.
      if (tool === "upload_image") {
        await new Promise((resolve) => setTimeout(resolve, 800));
        if (window.mockUploadError) throw { code: "tool_error", message: window.mockUploadError };
        return { payload: { url: `https://github.com/user-attachments/assets/${crypto.randomUUID()}` } };
      }
      if (tool === "list_pull_requests" && args.query)
        return { payload: await realSearch(args) };
      if (tool === "get_image") return { payload: await localImage(args) };
      if (tool === "wait_for_opened_link")
        return { payload: { pull: await nextOpenedLink(args) } };
      if (tool === "set_repos") return { payload: { repos: args.repos, file_groups: args.file_groups } };
      if (tool === "update_comment")
        return { payload: { body: args.body, body_html: `<p>${args.body}</p>` } };
      if (tool === "apply_suggestion")
        return {
          payload: { sha: "0".repeat(40), short_sha: "0000000", url: "", resolved: true },
        };
      const payload = await fixtureFor(tool, args).catch(() => ({}));
      return { payload };
    },
    invalidate: async () => {},
  }),
};

// Set window.mockOpenedLink to {repo, number, opened_at} to act as a link clicked in another app.
async function nextOpenedLink({ after }) {
  await new Promise((resolve) => setTimeout(resolve, 500));
  const link = window.mockOpenedLink;
  return link && link.opened_at > after ? link : null;
}

// The only tool that reaches GitHub from here: the code's colors come from it, and it changes nothing.
async function rendered(args) {
  const response = await fetch("/render_markdown", {
    method: "POST",
    body: JSON.stringify(args),
  });
  if (!response.ok) throw { code: "tool_error", message: "No answer" };
  return response.json();
}

// Read for real, like the colors of the code.
async function localImage(args) {
  const response = await fetch("/get_image", {
    method: "POST",
    body: JSON.stringify(args),
  });
  if (!response.ok) throw { code: "tool_error", message: "No image" };
  return response.json();
}

// Real too, since no recording can answer any text. Set window.mockOldServer to act as a server that can't search.
async function realSearch(args) {
  if (window.mockOldServer) return fixtureFor("list_pull_requests", args);
  const response = await fetch("/search_pulls", {
    method: "POST",
    body: JSON.stringify(args),
  });
  if (!response.ok) throw { code: "tool_error", message: await response.text() };
  return response.json();
}

// Read for real too, at the commit of the fixture.
async function localFile(args) {
  const response = await fetch("/file_text", {
    method: "POST",
    body: JSON.stringify(args),
  });
  if (!response.ok) throw { code: "tool_error", message: "No file" };
  return response.json();
}

async function fixtureFor(tool, args) {
  const name = fixtureName(tool, args ?? {});
  // Set window.mockAnswers[name] to act as something that changed on GitHub.
  if (window.mockAnswers?.[name]) return structuredClone(window.mockAnswers[name]);
  const response = await fetch(`/fixtures/${name}.json`);
  if (response.status !== 200)
    throw {
      code: "tool_error",
      message: `No fixture ${name}.json: record it with dev/record-fixtures.sh`,
    };
  return response.json();
}

function fixtureName(tool, args) {
  if (tool === "get_pull_request") return `${tool}-${args.number}`;
  const state = args.state === "closed" ? "-closed" : "";
  if (tool === "list_pull_requests")
    return `${tool}${state}${args.after ? "-older" : ""}`;
  return tool;
}
