// Local MCP server that gives the "PR review" artifact access to GitHub. Its code is in server/.
import { openLink } from "./server/local/opened-link.mjs";
import { serve } from "./server/protocol.mjs";

if (process.argv[2] === "open-link") await openLink(process.argv[3] ?? "");
else serve();
