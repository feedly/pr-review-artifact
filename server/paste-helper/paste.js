// "PR review paste.app": presses ⌘V in the Claude app, once the message box of the chat that just opened has the focus.
// It is an app of its own so that macOS gives the Accessibility permission to these lines only, not to node.
// Opened without `paste`, it asks for that permission. Any change here changes the app's signature, and macOS then
// wants the permission again.
ObjC.import("AppKit");
ObjC.import("ApplicationServices");
ObjC.bindFunction("AXUIElementCreateApplication", ["id", ["int"]]);
ObjC.bindFunction("AXUIElementSetAttributeValue", ["int", ["id", "id", "id"]]);
ObjC.bindFunction("AXUIElementCopyAttributeValue", [
  "int",
  ["id", "id", "id *"],
]);
ObjC.bindFunction("AXIsProcessTrustedWithOptions", ["bool", ["id"]]);

const CLAUDE_BUNDLE_ID = "com.anthropic.claudefordesktop";
const V_KEY = 9;
// The page is still on screen at first, and one of its own boxes can have the focus.
const PAGE_LEAVES_SECONDS = 0.8;
const POLL_SECONDS = 0.15;
const STEADY_POLLS = 3;
const GIVE_UP_SECONDS = 8;

function run() {
  const args = ObjC.deepUnwrap($.NSProcessInfo.processInfo.arguments);
  if (args.includes("paste")) return answer(pasteInClaude());
  answer(isAllowed(true) ? "allowed" : "not_allowed");
}

function pasteInClaude() {
  if (!isAllowed(false)) return "not_allowed";
  wait(PAGE_LEAVES_SECONDS);
  const polls = Math.ceil(GIVE_UP_SECONDS / POLL_SECONDS);
  let steady = 0;
  for (let poll = 0; poll < polls; poll++) {
    const claude = findClaudeInFront();
    steady = claude && isTextBoxFocused(claude) ? steady + 1 : 0;
    if (steady === STEADY_POLLS) {
      pressPaste(claude);
      return "pasted";
    }
    wait(POLL_SECONDS);
  }
  return "no_message_box";
}

function findClaudeInFront() {
  const app = $.NSWorkspace.sharedWorkspace.frontmostApplication;
  return !app.isNil() && app.bundleIdentifier.js === CLAUDE_BUNDLE_ID
    ? app.processIdentifier
    : null;
}

function isTextBoxFocused(pid) {
  const app = $.AXUIElementCreateApplication(pid);
  // Electron describes its windows only to the apps that ask for it.
  $.AXUIElementSetAttributeValue(app, $("AXManualAccessibility"), $(true));
  const focused = readAttribute(app, "AXFocusedUIElement");
  return !!focused && readAttribute(focused, "AXRole")?.js === "AXTextArea";
}

function readAttribute(element, name) {
  const value = Ref();
  const error = $.AXUIElementCopyAttributeValue(element, $(name), value);
  return error === 0 ? value[0] : null;
}

// Sent to Claude itself, so it can't land in another app that came in front meanwhile.
function pressPaste(pid) {
  for (const isDown of [true, false]) {
    const event = $.CGEventCreateKeyboardEvent($(), V_KEY, isDown);
    $.CGEventSetFlags(event, $.kCGEventFlagMaskCommand);
    $.CGEventPostToPid(pid, event);
  }
}

function isAllowed(shouldAsk) {
  return $.AXIsProcessTrustedWithOptions(
    $({ AXTrustedCheckOptionPrompt: shouldAsk })
  );
}

// Lets the run loop turn, which is what keeps the frontmost app up to date.
function wait(seconds) {
  $.NSRunLoop.currentRunLoop.runUntilDate(
    $.NSDate.dateWithTimeIntervalSinceNow(seconds)
  );
}

function answer(text) {
  $.NSFileHandle.fileHandleWithStandardOutput.writeData(
    $(text).dataUsingEncoding($.NSUTF8StringEncoding)
  );
}
