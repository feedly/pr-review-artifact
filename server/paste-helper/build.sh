#!/usr/bin/env bash
# Builds "PR review paste.app" in a folder, unless the one there comes from the same source: a new build loses the
# Accessibility permission it was given.
# Usage: build.sh <folder>
set -euo pipefail

source="$(cd "$(dirname "$0")" && pwd)/paste.js"
helper="${1:?Usage: build.sh <folder>}/PR review paste.app"
built_from="$helper/Contents/Resources/paste.js"
if cmp -s "$source" "$built_from"; then exit 0; fi

rm -rf "$helper"
osacompile -l JavaScript -o "$helper" "$source" 2>/dev/null
cp "$source" "$built_from"
plist="$helper/Contents/Info.plist"
plutil -replace CFBundleIdentifier -string "local.github-prs.paste" "$plist"
plutil -replace LSUIElement -bool true "$plist"
codesign --force --deep --sign - "$helper" 2>/dev/null
echo "Built $helper"
