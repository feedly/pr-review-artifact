# PR review, inside Claude

Review GitHub pull requests in a page that lives in the Claude desktop app: fewer clicks, Claude one click away, and yours to change.

![The page in the Claude desktop app: the open pull requests of a repository, with their sizes, labels, checks and reviews.](docs/list.webp)

It is a Claude artifact with most of GitHub's review experience, in sync with GitHub. A small server on your own computer calls GitHub with your `gh` login.

[Watch the demo](https://youtu.be/eUXmvNsXye0) · [Install it](#install) · [What you still need GitHub for](#limits) · [Change it](#the-two-skills)

[![Watch the 4-minute demo. The three ideas: optimized for your attention, connected to Claude, customizable to your liking. Then what makes it work: two skills, a server and links.](docs/overview.webp)](https://youtu.be/eUXmvNsXye0)

## 1. Optimized for your attention

When you review pull requests every day, the small things add up.

![A pull request on one page: the description, the code just below, and the Approve button always in view.](docs/attention.webp)

- **One page.** The description, then the code: you just scroll, with no tabs.
- **Approve in one click.** The button is always in view. On GitHub, it takes four clicks, even for a typo.

![The list of pull requests: the repositories are one click apart at the top, the small pull requests can be approved from the list, and faces show who wrote and who reviewed each one.](docs/list-access.webp)

- **Big or small, at a glance.** The list shows sizes from XS to XL. Approve the small ones without opening them; the large ones ask you to confirm.
- **Search like on GitHub.** The search box covers every pull request, open or closed, and takes `author:`, `label:` and the rest.
- **No waiting.** A pull request you already opened shows at once, then updates by itself. Handy when you go back and forth between two of them.
- **Less is more.** Only what a review needs is on the page.

## 2. Connected to Claude

You write your pull requests with Claude. Now you review them there too.

![A highlighted line of code, sent with Ask Claude Code to a session that already has the context.](docs/ask-claude.webp)

- **Highlight and ask.** Pick some code, a sentence of the description or a comment, and click Ask Claude Code. It opens in your local clone, with the pull request, the file and the lines.

![The Claude icon on a file opens it in Claude, next to the chat.](docs/file-viewer.webp)

- **Open a file in Claude.** Read the changes beside the chat, and ask as you go.

![A line, a comment and a file, all sent to the same Claude session.](docs/same-session.webp)

- **It remembers.** Your next question on the same pull request goes to the same session.
- **Back to the session that wrote it.** A Claude icon takes you to the local session that opened the pull request.
- **Polish a comment before you send it.** Claude makes your draft shorter and clearer, and tells you if you missed something.

## 3. Customizable to your liking

![The files of a large pull request, colored by kind: production, tests and research.](docs/customize.webp)

- **Your repositories**, one click apart, with your teammates' faces and filters for what is left to review.
- **Your kinds of files.** Colors tell production code from tests, research or anything you define. In large pull requests, the kinds you choose start folded.
- **Anything else.** Ask Claude to change it: the [second skill](#the-two-skills) is made for that.

## 4. Making it work

![A pull request link clicked in Slack opens in the page, inside Claude.](docs/slack-links.webp)

- **Links from Slack and other desktop apps** open here, with [Finicky](https://github.com/johnste/finicky). Other links go to your browser, as usual.
- **Copied links** too: copy one, and a bar offers to open it.
- **A small local server** talks to GitHub. Your login stays on your computer.

### The two skills

Open a Claude Code session in your clone of this repository, and ask.

| Skill                                                         | What it does                                                                                                            | Ask, for example                                                    |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| [Install](.claude/skills/install-pr-review-artifact/SKILL.md) | Sets everything up with you: it proposes your repositories, and asks before it changes anything. Also updates it later. | "Install my PR review artifact"                                     |
| [Change](.claude/skills/update-pr-review-artifact/SKILL.md)   | Edits the page or the server on a branch, or on your own fork, then updates your artifact once you agree.               | "Add a filter for my team's pull requests to my PR review artifact" |

Every version stays in git, so you can go back. If others could use your change, ask Claude to open a pull request here.

## Install

You need a Mac, the Claude desktop app, node 18 or later, and [`gh`](https://cli.github.com) logged in.

1. Clone this repository.
2. Open a Claude Code session in it.
3. Ask: "Install my PR review artifact".

Say yes to the links from Slack when it offers them. Most reviews start with a link, and without this step they keep opening github.com.

Everyone installs their own: the artifact only works for its owner, so sharing yours won't show any pull requests to others.

## Limits

- **You still need GitHub for the rest:** issues, Actions, repository settings, and merging someone else's pull request.
- **Mac only**, and only inside the Claude desktop app.
- **Links clicked on a web page stay in the browser.** Only those from desktop apps open here.
- **Just updated on GitHub?** It can take about ten seconds to show.
- **Made for GitHub's dark theme.** Light mode works but is less polished.

## Is it for you?

If you review a few pull requests a month, GitHub is fine. If reviews take a real part of your day, they are a workflow of their own, and this is worth a try.

It is also an example of a bigger idea: when a tool bugs you, you can build your own version, right next to Claude, and change anything in it.

## Good to know

- **Settings.** Click "PR review" at the top left to change the repositories and the kinds of files. They are kept on your computer, in `~/.config/github-prs-mcp/config.json`.
- **Clipboard.** To notice a copied link, the local server reads your clipboard. It passes on nothing but a link to a pull request of your repositories.
- **Permissions.** Pasting your question into an existing Claude session needs the macOS Accessibility permission, for a small app that does only that. Without it, you press ⌘V.
- **Undo the links.** Make your usual browser the default one again.
- **Also there:** review threads, suggested changes, reactions, images, viewed files, notifications, stacked pull requests, merging your own, and a full-screen mode.

Something goes wrong? Ask Claude in your clone: the install skill covers the usual cases. How the code works is in [CLAUDE.md](CLAUDE.md).

## License

[MIT](LICENSE). The icons come from [Octicons](https://github.com/primer/octicons), by GitHub, also under MIT.
