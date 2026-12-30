import { execFile } from "node:child_process";

export const GH_BIN = process.env.GH_BIN || "/opt/homebrew/bin/gh";
export const GIT_BIN = "/usr/bin/git";
export const OPEN_BIN = "/usr/bin/open";
const COPY_BIN = "/usr/bin/pbcopy";
const PASTE_BIN = "/usr/bin/pbpaste";

export function run(bin, args, options = {}) {
  return new Promise((resolve, reject) =>
    execFile(bin, args, options, (error, stdout) =>
      error ? reject(new Error(error.message)) : resolve(stdout)
    )
  );
}

export const readClipboard = () =>
  run(PASTE_BIN, ["-Prefer", "txt"]).catch(() => "");

// Without a UTF-8 locale, which apps don't pass on, pbcopy garbles accents and symbols.
export function copyToClipboard(text) {
  return new Promise((resolve, reject) => {
    const child = execFile(
      COPY_BIN,
      { env: { ...process.env, LC_CTYPE: "UTF-8" } },
      (error) => (error ? reject(new Error(error.message)) : resolve())
    );
    child.stdin.end(text);
  });
}
