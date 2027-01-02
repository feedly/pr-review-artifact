---
name: update-pr-review-artifact
description: Change your own "PR review" artifact, its page or its local github-prs server, on a branch of this repository or of your fork, try it, publish it to your artifact, and propose it back if you want. Use when someone wants to add, restyle, remove or fix something in the PR review page, such as a filter, a column, a color or a shortcut. To install it, or to get the latest version without changing the code, use install-pr-review-artifact.
---

# Change the PR review artifact

Below, `$PRR` is the root of the clone this file is in. The code is the source of truth and the artifact is only a build of `$PRR/page/`: never edit a published artifact in place, or the next update erases the change. Working on a branch keeps every version, so any change can be undone.

First check that the code is needed. The repositories, and the kinds of files with their colors and folding, are settings: "PR review" at the top left of the page changes them.

## Start a branch

1. `git -C $PRR status` and `git -C $PRR branch -vv`. If there is uncommitted work, or a branch with an earlier change of theirs, show it and ask whether to continue from it. Never discard it.
2. Work out where they can push: `gh repo view <owner/name of origin> --json viewerPermission`.
   - `WRITE`, `MAINTAIN` or `ADMIN`: use this repository.
   - Otherwise they need their own fork. Ask first, since it creates a repository on their GitHub account, and a fork of a public repository is public. Then, from `$PRR`: `gh repo fork --remote`. Their fork becomes `origin`, and the original `upstream`.
3. `git fetch --all`, then start a branch named after the change. Start from the default branch of the original repository, or from their own changes when they want to keep building on them.

## Make the change

1. Say in a sentence or two what will change on screen, and agree on it before writing code.
2. Read `$PRR/CLAUDE.md`: the map of the files, how things behave and why, and the pitfalls.
3. Prefer changing the page alone. A new server tool makes the app ask for every permission again, and a change in `server/` needs a restart of the app.
4. Try it in the browser pane against recorded pull requests, as "Changing the page" in `CLAUDE.md` says. The recordings hold real code and stay out of the repository.
5. Bump the version in the signature of `page/index.html`, then run the format and lint commands of `CLAUDE.md`.
6. Keep `README.md` and `CLAUDE.md` true when a behavior they describe changes.
7. Commit, after the check below.

### Keep private details out

Anyone may read this repository, its branches, its commit messages and its pull requests, and what was pushed once can stay readable after it is deleted. Do this check yourself before every push, without waiting to be asked: the person shouldn't have to think of it.

- **Never in it:** the names of their company, repositories, teammates, teams and customers; logins and email addresses; titles, numbers, branches or code of their pull requests; links to their artifact, chats or internal tools; paths with their user name; tokens; anything from the recordings, screenshots included. In examples, write `owner/name` and `someone`.
- **Fine to share:** a preference about the page, such as a color, a default, a shortcut or an order. Others may like it too.
- **Theirs alone:** which repositories they follow and the paths of their kinds of files. These are settings, kept on their computer. If a change needs such a value, make it a setting rather than writing it in the code.

Read the whole diff, the commit messages and the author's email address (`git log --format='%an <%ae>%n%B' <original>/<default branch>..HEAD`, then `git diff <original>/<default branch>...HEAD`), and look at each new image. Then search them for the owner and name of each repository they follow (`node $PRR/dev/call-tool.mjs list_repos`), their own login (`gh api user --jq .login`) and the logins in the recordings. Fix what you find before the push. If something private was already pushed, tell them at once: it takes more than a new commit to remove it.

## Put it in their artifact

1. Show `git diff --stat` and what changed on screen, and ask before replacing the artifact they use.
2. Check again that it holds nothing private (Keep private details out), then push the branch, so that what is published can always be found again.
3. Follow Update in `$PRR/.claude/skills/install-pr-review-artifact/SKILL.md`, from "Find their artifact", without pulling another branch over this one. Put the branch and the commit in the label of the published version.
4. They check it in the desktop app, the only place where it reaches GitHub.

To go back, check out the commit in the label of an earlier version and publish it the same way.

## Propose it back

Only when they ask. A pull request to the original repository can be read by everyone who has access to it.

1. Bring the branch up to date with the original's default branch, and keep it to one subject.
2. Do the check of Keep private details out again, on the whole branch and on the title and description.
3. Show them the title and the description, then open it with `gh pr create`.

## Get the latest version later

Merge the original's default branch into theirs rather than replacing it, so that their changes stay. When both changed the same lines, show what each side does and ask which to keep. Then publish as above.
