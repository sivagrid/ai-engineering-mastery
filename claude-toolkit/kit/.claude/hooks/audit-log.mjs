#!/usr/bin/env node
/** PostToolUse (matcher: *) — append every tool call to .claude/logs/tool-audit.jsonl (gitignored). */
import fs from "node:fs";
import path from "node:path";
import { readInput } from "./lib.mjs";

const input = readInput();
const dir = path.join(input.cwd ?? process.cwd(), ".claude", "logs");
fs.mkdirSync(dir, { recursive: true });
const entry = {
  ts: new Date().toISOString(),
  session: input.session_id,
  event: input.hook_event_name,
  tool: input.tool_name,
  // Never log full file contents or secrets — keep only a short, redacted summary.
  summary: JSON.stringify(input.tool_input ?? {}).replace(/(api[_-]?key|token|password|secret)"\s*:\s*"[^"]*"/gi, '$1":"[REDACTED]"').slice(0, 300),
};
fs.appendFileSync(path.join(dir, "tool-audit.jsonl"), JSON.stringify(entry) + "\n");
process.exit(0);
