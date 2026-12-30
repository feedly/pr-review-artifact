// Calls one tool of server.mjs and prints its answer, without the desktop app.
// Usage: node dev/call-tool.mjs <tool> ['{"json":"arguments"}']
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SERVER_FILE = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "server.mjs"
);

printToolAnswer(process.argv[2], JSON.parse(process.argv[3] || "{}"));

function printToolAnswer(name, args) {
  const request = {
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name, arguments: args },
  };
  const { stdout } = spawnSync(process.execPath, [SERVER_FILE], {
    input: JSON.stringify(request) + "\n",
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    stdio: ["pipe", "pipe", "inherit"],
  });
  const { result } = JSON.parse(stdout);
  const { text } = result.content[0];
  if (result.isError) {
    console.error(text);
    process.exitCode = 1;
  } else process.stdout.write(text + "\n");
}
