// Calls GitHub through the `gh` CLI, so the token never leaves gh's keyring.
import { execFile } from "node:child_process";
import { GH_BIN } from "../local/processes.mjs";

export async function graphql(query, variables) {
  const args = ["api", "graphql", "-f", `query=${query}`];
  for (const [key, value] of Object.entries(variables))
    args.push(typeof value === "number" ? "-F" : "-f", `${key}=${value}`);
  const result = await ghJson(args);
  if (result.errors?.length)
    throw new Error(result.errors.map((error) => error.message).join("; "));
  return result.data;
}

// Keeps the data GitHub could resolve when some items fail, such as a deleted issue.
export async function graphqlPartial(query) {
  const result = await ghJson(["api", "graphql", "-f", `query=${query}`]).catch(
    (error) => {
      if (!error.stdout?.trim().startsWith("{")) throw error;
      return JSON.parse(error.stdout);
    }
  );
  if (!result.data)
    throw new Error(
      result.errors?.map((error) => error.message).join("; ") || "No data"
    );
  return result.data;
}

// Sends the input as a JSON variable, so no value is ever written into the query.
export async function mutate(name, fields, input) {
  const inputType = `${name[0].toUpperCase()}${name.slice(1)}Input!`;
  const result = await rest("POST", "graphql", {
    query: `mutation($input:${inputType}){${name}(input:$input){${fields}}}`,
    variables: { input },
  });
  if (result.errors?.length)
    throw new Error(result.errors.map((error) => error.message).join("; "));
  return result.data[name];
}

export function rest(method, path, payload) {
  return ghJson(
    ["api", "-X", method, path, "--input", "-"],
    JSON.stringify(payload)
  );
}

export async function ghJson(args, stdin) {
  return JSON.parse(await ghText(args, stdin));
}

export function ghText(args, stdin) {
  return runGh(args, "utf8", stdin);
}

export function ghBytes(args) {
  return runGh(args, "buffer");
}

function runGh(args, encoding, stdin) {
  return new Promise((resolve, reject) => {
    const child = execFile(
      GH_BIN,
      args,
      { encoding, maxBuffer: 64 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error)
          return reject(
            Object.assign(
              new Error(
                (String(stderr) || String(stdout) || error.message).trim()
              ),
              { stdout }
            )
          );
        resolve(stdout);
      }
    );
    if (stdin !== undefined) child.stdin.end(stdin);
  });
}
