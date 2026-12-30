#!/usr/bin/env bash
# Records what the page reads from github-prs (read-only tools only) as JSON fixtures for dev/serve.mjs.
# Usage: record-fixtures.sh <owner/repo> <pr number>... (fixtures go to $FIXTURES_DIR, default ~/.cache/github-prs-mcp/fixtures)
set -euo pipefail

repo="$1"
shift
repo_dir="$(cd "$(dirname "$0")/.." && pwd)"
fixtures_dir="${FIXTURES_DIR:-$HOME/.cache/github-prs-mcp/fixtures}"
mkdir -p "$fixtures_dir"

# Serves the repository without following it.
GITHUB_PRS_CONFIG="$(mktemp)"
export GITHUB_PRS_CONFIG
trap 'rm -f "$GITHUB_PRS_CONFIG"' EXIT
printf '{"repos":["%s"]}' "$repo" >"$GITHUB_PRS_CONFIG"

record() {
  local tool="$1" arguments="$2" file="$3"
  node "$repo_dir/dev/call-tool.mjs" "$tool" "$arguments" >"$fixtures_dir/$file"
  echo "$fixtures_dir/$file"
}

record suggest_repos '{}' suggest_repos.json
record list_repos '{}' list_repos.json
record list_pull_requests "{\"repo\":\"$repo\"}" list_pull_requests.json
record list_pull_requests "{\"repo\":\"$repo\",\"state\":\"closed\"}" list_pull_requests-closed.json
record_older() {
  local newest="$1" arguments="$2"
  local cursor
  cursor="$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1])).end_cursor ?? ""' "$fixtures_dir/$newest.json")"
  [ -z "$cursor" ] || record list_pull_requests "{$arguments,\"after\":\"$cursor\"}" "$newest-older.json"
}
record_older list_pull_requests "\"repo\":\"$repo\""
record_older list_pull_requests-closed "\"repo\":\"$repo\",\"state\":\"closed\""
record list_notifications '{}' list_notifications.json
for number in "$@"; do
  record get_pull_request "{\"repo\":\"$repo\",\"number\":$number}" "get_pull_request-$number.json"
done
