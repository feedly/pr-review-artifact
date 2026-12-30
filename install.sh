#!/usr/bin/env bash
# Installs the github-prs MCP server and registers it in the Claude desktop app.
# Usage: install.sh [owner/repo,owner/repo,...]
# Without repositories, the ones already followed stay; they can be changed from the page at any time.
set -euo pipefail

repos="${1:-}"
repo_dir="$(cd "$(dirname "$0")" && pwd)"
install_dir="$HOME/.local/share/github-prs-mcp"
repos_config="${GITHUB_PRS_CONFIG:-$HOME/.config/github-prs-mcp/config.json}"
config="${CLAUDE_DESKTOP_CONFIG:-$HOME/Library/Application Support/Claude/claude_desktop_config.json}"

gh_bin="$(command -v gh || true)"
[ -n "$gh_bin" ] || { echo "gh is not installed: brew install gh, then gh auth login" >&2; exit 1; }
gh auth status >/dev/null 2>&1 || { echo "gh is not logged in: run gh auth login" >&2; exit 1; }

# The desktop app starts servers without the shell's PATH, which version-manager shims (volta, nvm, asdf) need:
# register the real node binary.
node_bin="$(node -p 'process.execPath' 2>/dev/null || true)"
[ -n "$node_bin" ] || { echo "node is not installed (version 18 or later)" >&2; exit 1; }

mkdir -p "$(dirname "$config")"
[ -f "$config" ] || echo '{}' > "$config"

# Installs from before the config file had the repositories in the server's arguments.
if [ -z "$repos" ] && [ ! -f "$repos_config" ]; then
  repos="$("$node_bin" -p '
    const data = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
    data.mcpServers?.["github-prs"]?.args?.[1] ?? ""
  ' "$config")"
fi
if [ -n "$repos" ]; then
  set_repos="$("$node_bin" -p 'JSON.stringify({repos: process.argv[1].split(",").map((repo) => repo.trim()).filter(Boolean)})' "$repos")"
  GH_BIN="$gh_bin" "$node_bin" "$repo_dir/dev/call-tool.mjs" set_repos "$set_repos" >/dev/null
fi

mkdir -p "$install_dir"
cp "$repo_dir/server.mjs" "$install_dir/server.mjs"
# Replaced as a whole, so no module of an earlier version stays behind.
rm -rf "$install_dir/server"
cp -R "$repo_dir/server" "$install_dir/server"
built_helper="$(bash "$repo_dir/server/paste-helper/build.sh" "$install_dir")"

cp "$config" "$config.bak"
"$node_bin" -e '
const fs = require("fs");
const [config, node, server, gh] = process.argv.slice(1);
const data = JSON.parse(fs.readFileSync(config, "utf8"));
data.mcpServers = data.mcpServers || {};
data.mcpServers["github-prs"] = {command: node, args: [server], env: {GH_BIN: gh}};
fs.writeFileSync(config, JSON.stringify(data, null, 2));
' "$config" "$node_bin" "$install_dir/server.mjs" "$gh_bin"

echo "Installed $install_dir/server.mjs"
if [ -f "$repos_config" ]; then
  echo "Your repositories are in $repos_config: $(tr -d '\n' < "$repos_config")"
else
  echo "No repositories yet: the page asks for them when it opens"
fi
echo "Registered github-prs in $config (previous config in $config.bak)"
# Only for a new build: macOS keeps the answer given to the last one. Opened by itself, the helper asks for the permission.
if [ -n "$built_helper" ]; then
  open -g "$install_dir/PR review paste.app" || true
  echo "Optional: allow \"PR review paste\" in System Settings > Privacy & Security > Accessibility, and your messages are pasted in the chats you go back to"
fi
echo "Quit and reopen the Claude desktop app to start it."
