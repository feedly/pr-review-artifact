#!/usr/bin/env bash
# Opens the pull request links clicked in other apps (Slack, Mail, ...) in the PR review artifact (macOS).
# Usage: install-links.sh <link to your artifact>
# Run install.sh first. Finicky, the link router, has to be installed and made the default browser by hand.
set -euo pipefail

artifact="${1:-}"
artifact="${artifact%%[?#]*}"
artifact="${artifact%/}"
artifact="${artifact##*/}"
[[ "$artifact" =~ ^[A-Za-z0-9_-]+$ ]] || { echo "Usage: install-links.sh <link to your artifact>" >&2; exit 1; }

install_dir="$HOME/.local/share/github-prs-mcp"
server="$install_dir/server.mjs"
helper="$install_dir/PR review links.app"
repos_config="${GITHUB_PRS_CONFIG:-$HOME/.config/github-prs-mcp/config.json}"
finicky_config="$HOME/.finicky.js"
finicky_id="se.johnste.finicky"

node_bin="$(node -p 'process.execPath' 2>/dev/null || true)"
[ -n "$node_bin" ] || { echo "node is not installed (version 18 or later)" >&2; exit 1; }
grep -q '"open-link"' "$server" 2>/dev/null || { echo "Run install.sh first: $server is missing or too old" >&2; exit 1; }

default_browser="$(osascript -l JavaScript -e '
  ObjC.import("AppKit");
  const app = $.NSWorkspace.sharedWorkspace.URLForApplicationToOpenURL($.NSURL.URLWithString("https://github.com"));
  $.NSBundle.bundleWithURL(app).bundleIdentifier.js')"
# Finicky is the default on a second run: the browser saved by the first one stays.
if [ "$(tr '[:upper:]' '[:lower:]' <<< "$default_browser")" = "$finicky_id" ]; then default_browser=""; fi

browser="$("$node_bin" -e '
const fs = require("fs");
const path = require("path");
const [file, artifact, defaultBrowser] = process.argv.slice(1);
const config = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
config.artifact = artifact;
config.browser = defaultBrowser || config.browser || "com.apple.Safari";
fs.mkdirSync(path.dirname(file), {recursive: true});
fs.writeFileSync(file, JSON.stringify(config, null, 2) + "\n");
console.log(config.browser);
' "$repos_config" "$artifact" "$default_browser")"

# A router can only open apps, so this one passes the link on to the server's open-link command.
rm -rf "$helper"
osacompile -o "$helper" \
  -e 'on open location link' \
  -e "do shell script quoted form of \"$node_bin\" & \" \" & quoted form of \"$server\" & \" open-link \" & quoted form of link" \
  -e 'end open location'
plist="$helper/Contents/Info.plist"
plutil -replace CFBundleIdentifier -string "local.github-prs.links" "$plist"
plutil -replace LSUIElement -bool true "$plist"
codesign --force --deep --sign - "$helper" 2>/dev/null

rules="$(mktemp)"
trap 'rm -f "$rules"' EXIT
cat > "$rules" <<RULES
// Pull request links open in the PR review artifact, everything else in the browser.
const isPullRequest = (url) =>
  url.host === "github.com" && /^\/[^/]+\/[^/]+\/pull\/\d+/.test(url.pathname);
// The page marks its own links to GitHub, which would come back to it otherwise.
const staysOnGithub = (url) => /[?&]on=github(&|$)/.test(url.search);

export default {
  defaultBrowser: "$browser",
  handlers: [
    {
      match: (url) => isPullRequest(url) && !staysOnGithub(url),
      browser: { name: "$helper", appType: "path" },
    },
  ],
};
RULES
echo "Pull request links will open artifact $artifact, and the others $browser"
if [ ! -e "$finicky_config" ]; then
  cp "$rules" "$finicky_config"
  echo "Wrote $finicky_config"
elif ! cmp -s "$rules" "$finicky_config"; then
  echo "You already have $finicky_config: add this handler to it yourself."
  cat "$rules"
fi
[ -d "/Applications/Finicky.app" ] || [ -d "$HOME/Applications/Finicky.app" ] ||
  echo "Install the router: brew install --cask finicky (with --appdir=~/Applications if you aren't an administrator)"
echo "Then open Finicky and make it the default browser. To undo: make $browser the default browser again."
