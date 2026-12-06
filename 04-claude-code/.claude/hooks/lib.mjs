/**
 * Tiny helpers shared by the hook scripts.
 * Hook protocol (Claude Code, verified 2026-12-06 — https://code.claude.com/docs/en/hooks):
 *  - Claude Code sends one JSON object on stdin (session_id, cwd, hook_event_name, tool_name, tool_input, ...)
 *  - exit 0  -> success; stdout is parsed as JSON if it is a single JSON object
 *  - exit 2  -> blocking error on events that can block; stderr is shown to Claude as the reason
 *  - other   -> non-blocking error
 */
import fs from "node:fs";

export function readInput() {
  const raw = fs.readFileSync(0, "utf8");
  try {
    return raw.trim() ? JSON.parse(raw) : {};
  } catch {
    process.stderr.write("hook: stdin was not valid JSON\n");
    process.exit(1); // non-blocking error: never wedge the session because of a hook bug
  }
}

/** PreToolUse decision via structured JSON output. */
export function preToolDecision(decision, reason) {
  process.stdout.write(
    JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: decision, permissionDecisionReason: reason } }),
  );
  process.exit(0);
}

/** Block with exit code 2; stderr becomes the reason Claude sees. */
export function blockWithExit2(reason) {
  process.stderr.write(reason + "\n");
  process.exit(2);
}

export const normalizePath = (p = "") => p.replace(/\\/g, "/");
