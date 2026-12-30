// The Model Context Protocol over stdio, one JSON message per line.
import { createInterface } from "node:readline";
import { TOOLS } from "./tools.mjs";

const SERVER_VERSION = "1.12.0";

export function serve() {
  createInterface({ input: process.stdin }).on("line", (line) => {
    if (!line.trim()) return;
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      return;
    }
    handle(message).catch((error) =>
      send({
        jsonrpc: "2.0",
        id: message.id,
        error: { code: -32603, message: error.message },
      })
    );
  });
}

async function handle(message) {
  const { id, method, params } = message;
  if (method === "initialize") {
    return send({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: params?.protocolVersion ?? "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name: "github-prs", version: SERVER_VERSION },
      },
    });
  }
  // JSON leaves the handlers out.
  if (method === "tools/list")
    return send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
  if (method === "tools/call")
    return send({ jsonrpc: "2.0", id, result: await callTool(params) });
  if (method === "ping") return send({ jsonrpc: "2.0", id, result: {} });
  if (id !== undefined)
    send({
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Unknown method ${method}` },
    });
}

async function callTool({ name, arguments: input }) {
  const tool = TOOLS.find((candidate) => candidate.name === name);
  if (!tool)
    return {
      isError: true,
      content: [{ type: "text", text: `Unknown tool ${name}` }],
    };
  try {
    return {
      content: [
        { type: "text", text: JSON.stringify(await tool.handler(input ?? {})) },
      ],
    };
  } catch (error) {
    return { isError: true, content: [{ type: "text", text: error.message }] };
  }
}

function send(message) {
  process.stdout.write(JSON.stringify(message) + "\n");
}
