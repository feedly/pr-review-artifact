export const SERVER = "host:github-prs";
export const SMALL_LINES = 400;
export const SMALL_FILES = 10;
export const PREFETCH = 8;
// The colors a kind of files can have: CSS variables --group-green …, in css/colors.css.
export const GROUP_COLORS = ["green", "blue", "yellow", "purple", "gray"];
// The kinds of files when the person has set none. The one without paths takes the files that match no other.
export const DEFAULT_FILE_GROUPS = {
  colors: true,
  groups: [
    { name: "Code", color: "green" },
    {
      name: "Tests",
      color: "blue",
      fold: true,
      paths: [
        "test",
        "tests",
        "__tests__",
        "test_*",
        "spec",
        "*_test",
        "*_tests",
        "*.test.*",
        "*.spec.*",
        "*_test.*",
      ],
    },
  ],
};
// A large pull request with fewer changed lines of main code than this doesn't fold the rest.
export const FOLD_MAIN_MIN_LINES = 50;
// Approving from the list in one click is for PRs of these sizes; larger ones ask first.
export const ONE_CLICK_APPROVE_SIZES = ["XS", "S", "M"];
export const CACHE = { staleTime: 20000, gcTime: 7 * 24 * 3600 * 1000 };
// For answers that never change, such as the colors of a given piece of code.
export const IMMUTABLE_CACHE = {
  staleTime: CACHE.gcTime,
  gcTime: CACHE.gcTime,
};
export const REPO_SUGGESTIONS_CACHE = {
  staleTime: 24 * 3600 * 1000,
  gcTime: CACHE.gcTime,
};
// How many lines a click on an arrow of a diff shows, as on GitHub.
export const EXPAND_LINES = 20;
// GitHub's Markdown API takes up to 400 KB at once.
export const HIGHLIGHT_BATCH_MAX_CHARS = 150_000;
// How long the typing stops before the search goes to GitHub.
export const SEARCH_TYPING_PAUSE_MS = 300;
// How often the page asks GitHub whether what is on screen changed. It costs 1 of the 5,000 points of an hour.
export const CHANGES_CHECK_SECONDS = 10;
// With a server too old for that check, what is on screen is loaded again this often.
export const RELOAD_WITHOUT_CHECK_SECONDS = 30;
// How often the Notifications tab asks GitHub again while the page is open; it also refreshes on Refresh.
export const NOTIFICATIONS_REFRESH_MINUTES = 2;
// Each call runs gh on this computer: a large selection goes a few at a time.
export const NOTIFICATION_CALLS_AT_ONCE = 5;
// Each repository's color, by its position in the tabs: CSS variables --repo-0 … --repo-5.
export const REPO_COLOR_COUNT = 6;
export const REASON2TEXT = {
  review_requested: "review requested",
  comment: "commented",
  mention: "mentioned",
  team_mention: "team mentioned",
  author: "author",
  assign: "assigned",
  ci_activity: "ci activity",
  state_change: "state change",
  subscribed: "subscribed",
  manual: "subscribed",
  approval_requested: "approval requested",
  security_alert: "security alert",
  invitation: "invitation",
};
// How long after a clipboard check the next one waits, while the pointer moves over the page.
export const CLIPBOARD_CHECK_SECONDS = 4;
// How long to wait after a failed call before listening again for links clicked in other apps.
export const OPENED_LINK_RETRY_SECONDS = 5;
export const REACTION2EMOJI = {
  THUMBS_UP: "👍",
  THUMBS_DOWN: "👎",
  LAUGH: "😄",
  HOORAY: "🎉",
  CONFUSED: "😕",
  HEART: "❤️",
  ROCKET: "🚀",
  EYES: "👀",
};
// The highlighted code given to Ask Claude Code; the server cuts the whole prompt at 12,000 characters.
export const SNIPPET_MAX_CHARS = 8000;
export const PROMPT_MAX_CHARS = 12_000;
