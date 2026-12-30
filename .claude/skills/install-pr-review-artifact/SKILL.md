---
name: install-pr-review-artifact
description: Install, update or troubleshoot your own "PR review" artifact, a faster GitHub pull request page in the Claude desktop app, and send the pull request links clicked in Slack and other apps to it. Use when someone wants the PR review artifact, says "install/update/refresh/sync PR review", wants PR links from Slack to open in it, says a link opens the wrong thing, or wants to change its repositories, or the colors or folding of test files.
---

# Install the PR review artifact

Below, `$PRR` is the root of the clone this file is in. `$PRR/README.md` says what the page does, `$PRR/CLAUDE.md` how to change it.

An installation has three parts. The third matters as much as the others: the page only pays off as the one place where someone reads pull requests, and most of those start from a link in Slack.

1. **The local server** `github-prs`, which calls GitHub with their own `gh` login.
2. **The artifact**, built from `$PRR/page/`. Everyone needs their own: a `host:` server works only for the artifact's owner, and only in the Claude desktop app, so a shared or forked artifact loads no PRs.
3. **The link routing**, so that a PR link clicked in Slack opens that PR in the artifact.

## What it needs

macOS only: the server uses `open` and `pbpaste`, and the routing is made of Mac apps.

- The Claude desktop app.
- node 18 or later.
- `gh`, logged in (`gh auth status`): `brew install gh`, then they run `gh auth login`.
- [Finicky](https://github.com/johnste/finicky), for the routing: a small app that acts as the default browser and sends each link to an app by rules. Checked with 4.2.2.

## Install the page

1. Work out which repositories to show. If they already follow some (`node $PRR/dev/call-tool.mjs list_repos`), keep those. Otherwise `node $PRR/dev/call-tool.mjs suggest_repos` ranks the ones they contributed to over the last 12 months, by merged PRs, then commits. Propose the ones that stand out, most active first, with their counts: usually 1 to 4. Let them change the list.
2. Ask before running `bash $PRR/install.sh owner/name,owner/other`: it changes the Claude desktop config (it keeps a `.bak`). The list goes to `~/.config/github-prs-mcp/config.json`, on their computer only.
   It also builds `PR review paste.app`, which pastes their message in a Claude chat they go back to, and macOS asks for the Accessibility permission for it. It is optional, and only they can give it: System Settings > Privacy & Security > Accessibility. Without it, they press ⌘V themselves.
3. They quit the desktop app completely (Cmd+Q) and reopen it. It starts servers only at launch.
4. Create the artifact: publish every file under `$PRR/page/`, each at its path relative to `page/` (`index.html`, `css/base.css`, `js/views/diff.js`, …), with the title `PR review` and the icon `code`. If the publishing tool can't read `$PRR`, publish a copy from the scratchpad. Then declare:
   ```json
   {"mcp": {"servers": [{"server": "host:github-prs", "tools": ["list_repos", "set_repos", "suggest_repos", "list_pull_requests", "get_pull_request", "get_latest_changes", "submit_review", "merge_pull_request", "open_claude_code", "list_notifications", "mark_notification_read", "mark_notification_done", "unsubscribe_notification", "mark_pull_request_read", "set_reaction", "set_file_viewed", "add_review_comment", "reply_to_thread", "update_comment", "delete_comment", "set_thread_resolved", "apply_suggestion", "render_markdown", "get_image", "upload_image", "get_clipboard_pull_request", "wait_for_opened_link"]}]}, "ui": {"claims": "all"}}
   ```
5. They open its link in the desktop app, which asks once to allow `github-prs`. It then asks once for each action that writes (reviewing, reacting, marking as read…): tick "Don't ask again" before Allow, since it isn't ticked by default. An update that changes the list of tools asks again.
6. Set the kinds of files. The page colors the main code apart from the rest, and folds the rest in large PRs. By default it only knows code and tests, by common names (`tests`, `*_test`, `*.test.*`…).
   - Look at the folders of their repositories (`git ls-files` in a clone, or `gh api repos/<repo>/contents`) for others that aren't production: research, notebooks, benchmarks, generated files.
   - Propose a short list and ask which paths should have their own color, and which should start folded.
   - Save it, with every group since it replaces the list:
     `node $PRR/dev/call-tool.mjs set_repos '{"file_groups": {"colors": true, "groups": [{"name": "Code", "color": "green"}, {"name": "Tests", "color": "blue", "fold": true, "paths": ["tests", "*.test.*"]}]}}'`
   - Colors: `green`, `blue`, `yellow`, `purple`, `gray`. The first group that matches counts, and the one without `paths` takes all the other files, config included. A path is the name of a folder or file at any depth, or a path from the root when it has a `/`.
7. Tell them that "PR review", at the top left of the page, changes the repositories and the kinds of files at any time, and can turn the colors off.

## Route the links from Slack

Recommend this to everyone, right after the page works. It changes their default browser, so get a yes first.

1. `bash $PRR/install-links.sh <link to their artifact>`. It saves the artifact and their current browser, builds the helper app `PR review links.app`, and writes `~/.finicky.js`. If they already have a `~/.finicky.js`, it leaves it alone and prints the handler to add.
2. `brew install --cask finicky`. It asks for an administrator password; without one, add `--appdir="$HOME/Applications"`.
3. They open Finicky once and make it the default browser. Only they can: macOS asks them to confirm.
4. Test the whole path before calling it done. Links sent during Finicky's very first launch can be lost, so launch it first.
   - `open https://github.com/<followed repo>/pull/<number>` opens the artifact **on that PR**.
   - The same with another PR while the page is open changes the PR.
   - `open https://github.com/<followed repo>/issues` opens their usual browser.
   - Then they click a PR link in Slack.

What still goes to the browser, on purpose: anything but a PR, PRs of repositories they don't follow, and the page's own links to GitHub, which end with `on=github`. Links clicked inside a browser never leave it. To undo it all, they make their browser the default one again.

### How a click reaches the right PR

Slack → Finicky (default browser) → `PR review links.app` → `server.mjs open-link <url>` → the desktop app opens the artifact → the page asks the server which PR was clicked, and shows it.

The app's link to an artifact can't carry the PR: with a `#…` at the end, the app refuses it. So `open-link` leaves the PR in `~/.cache/github-prs-mcp/opened-link.json`, and the page, while it is on screen, waits for it with `wait_for_opened_link`. That gives most of the answers below.

### When a click goes wrong

- **The artifact opens, but not on the PR clicked.** Nearly always, the app still runs an older server: Cmd+Q and reopen it. Otherwise, the artifact is older than the routing (see Update), or its declaration misses `wait_for_opened_link`. A link is also dropped after 2 minutes.
- **The browser opens instead.** Check, in this order: Finicky is the default browser; the repository is followed; the link is a PR; it wasn't clicked in a browser.
- **Another artifact opens, or none.** They made a new artifact since: run `install-links.sh` again with its link.
- **Nothing opens.** Try each step alone, from the end:
  `node ~/.local/share/github-prs-mcp/server.mjs open-link <url>`, then
  `open -a "$HOME/.local/share/github-prs-mcp/PR review links.app" <url>`, then
  `open <url>`. The first one that fails is the culprit.
- **It worked, then stopped after an update of node.** The app's config and the helper hold the full path of node, which can carry its version. Run `install.sh` (without repositories) and `install-links.sh <link>` again, then restart the app.

## Update

When someone says "update", "refresh" or "sync PR review", pull `$PRR` first, then:

1. **Find their artifact.** Among their own artifacts named `PR review`, it is the one whose `index.html` has `<meta name="pr-review-artifact" content="skill=install-pr-review-artifact; version=N">`. Ask before touching one without that tag.
2. **Compare the page.** Compare the sha256 of its files with `cd $PRR/page && find . -type f | sort | xargs shasum -a 256`. `index.html` can differ by its `<title>` alone. If the live version `N` is higher than the repo's, someone published changes that never reached the repo: bring them back and say so before overwriting anything.
3. **Republish.** If the tool list above changed, declare it first. Then publish every file of `page/` over it, replacing, so that files no longer used go away.
4. **Compare the server.** If `cmp $PRR/server.mjs ~/.local/share/github-prs-mcp/server.mjs` or `diff -r $PRR/server ~/.local/share/github-prs-mcp/server` differs, ask, then run `install.sh` without repositories, which keeps theirs. They Cmd+Q and reopen the app.
5. **Check the kinds of files.** If `node $PRR/dev/call-tool.mjs list_repos` gives `"file_groups": null`, they still have the defaults: offer step 6 of Install the page.
6. **Check the routing.** If `~/.local/share/github-prs-mcp/PR review links.app` is missing, their PR links still open github.com: recommend Route the links from Slack. If `~/.finicky.js` has `isFromClaude`, it is an older rule that leaves out links clicked in Claude chats: once the page is updated, propose the handler that `install-links.sh` prints. In the other order, the page's Open on GitHub would come back to the page.

## When the page doesn't load

- "Not connected to GitHub": the page isn't open in the desktop app, or the server didn't start. Look for `github-prs` in the app's Developer settings, and at `~/Library/Logs/Claude/mcp-server-github-prs.log`.
- "Not one of your repositories": click "PR review" in the page and add it.
- Messages are no longer pasted in the chat they go back to: an update rebuilt the helper. In System Settings > Privacy & Security > Accessibility, they remove "PR review paste", then `open "$HOME/.local/share/github-prs-mcp/PR review paste.app"` asks again.
- "Your github-prs server is older than this page": run `install.sh`, then Cmd+Q and reopen the app.
- To test the server alone: `node $PRR/dev/call-tool.mjs list_repos`.
