#!/usr/bin/env node
/**
 * Stop hook: when Claude tries to finish, run the test command; if tests fail, block stopping and send the
 * failure summary back so Claude keeps working. A per-session counter prevents infinite loops: after
 * MAX_BLOCKS consecutive blocks the hook lets Claude stop (and says why).
 *
 * Configure:  "Stop": [{ "hooks": [{ "type": "command", "command": "node \"${CLAUDE_PROJECT_DIR}/.claude/hooks/stop-tests-gate.mjs\"", "timeout": 300 }] }]
 * Env:        STOP_GATE_CMD (default "npm test --silent"), STOP_GATE_MAX_BLOCKS (default 3)
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readInput } from "./lib.mjs";

const MAX_BLOCKS = Number(process.env.STOP_GATE_MAX_BLOCKS ?? 3);
const CMD = process.env.STOP_GATE_CMD ?? "npm test --silent";

export function counterFile(sessionId) {
  return path.join(os.tmpdir(), `claude-stop-gate-${String(sessionId ?? "unknown").replace(/[^\w-]/g, "_")}.json`);
}

export function decide(testsPassed, blocksSoFar, maxBlocks = MAX_BLOCKS) {
  if (testsPassed) return { block: false, reset: true };
  if (blocksSoFar >= maxBlocks) return { block: false, reset: true, note: `tests still failing after ${maxBlocks} attempts; stopping to ask the human` };
  return { block: true, reset: false };
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("stop-tests-gate.mjs")) {
  const input = readInput();
  const file = counterFile(input.session_id);
  const blocks = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")).blocks : 0;
  const run = spawnSync(CMD, { cwd: input.cwd ?? process.cwd(), shell: true, encoding: "utf8", timeout: 280_000 });
  const passed = run.status === 0;
  const d = decide(passed, blocks);
  if (d.reset) fs.rmSync(file, { force: true });
  else fs.writeFileSync(file, JSON.stringify({ blocks: blocks + 1 }));
  if (d.block) {
    const tail = `${run.stdout ?? ""}\n${run.stderr ?? ""}`.trim().split("\n").slice(-30).join("\n");
    process.stdout.write(JSON.stringify({ decision: "block", reason: `Tests are failing (\`${CMD}\`). Fix them before finishing.\n\n${tail}` }));
  } else if (d.note) {
    process.stdout.write(JSON.stringify({ systemMessage: d.note }));
  }
  process.exit(0);
}
