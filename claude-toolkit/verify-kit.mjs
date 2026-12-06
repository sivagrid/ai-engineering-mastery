#!/usr/bin/env node
/**
 * Verifies the toolkit kit offline:
 *  1. settings.json / CLAUDE.md / hooks wiring (project 04 validator)
 *  2. skills + agents frontmatter (project 13 validator, via tsx)
 *  3. hook behaviour: real stdin/stdout protocol for each hook
 * Usage: node claude-toolkit/verify-kit.mjs   (from the repo root, after npm install)
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const kit = path.join(here, "kit");
const hooks = path.join(kit, ".claude", "hooks");
let failures = 0;

function check(name, fn) {
  try {
    fn();
    console.log(`✔ ${name}`);
  } catch (e) {
    failures++;
    console.log(`✖ ${name}\n    ${e.message}`);
  }
}

const runHook = (file, input) => {
  const r = spawnSync(process.execPath, [path.join(hooks, file)], { input: JSON.stringify(input), encoding: "utf8", cwd: kit });
  return { status: r.status, stdout: r.stdout.trim(), json: r.stdout.trim() ? JSON.parse(r.stdout) : undefined };
};

check("settings + CLAUDE.md + hook wiring (04 validator)", () => {
  const r = spawnSync(process.execPath, [path.join(root, "04-claude-code/scripts/validate-claude-config.mjs"), kit], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout);
});

check("skills + agents (13 validator)", () => {
  const r = spawnSync(process.execPath, ["--import", "tsx", path.join(root, "13-claude-skills/src/cli.ts"), kit], { encoding: "utf8", cwd: root });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

check("guard-bash denies force push, allows npm test", () => {
  assert.equal(runHook("guard-bash.mjs", { tool_input: { command: "git push --force origin main" } }).json.hookSpecificOutput.permissionDecision, "deny");
  assert.equal(runHook("guard-bash.mjs", { tool_input: { command: "npm test" } }).stdout, "");
});

check("protect-files denies migrations", () => {
  assert.equal(runHook("protect-files.mjs", { tool_input: { file_path: "migrations/002.sql" } }).json.hookSpecificOutput.permissionDecision, "deny");
});

check("no-secrets denies AWS-style keys", () => {
  assert.equal(runHook("no-secrets.mjs", { tool_input: { content: "key=AKIAABCDEFGHIJKLMNOP" } }).json.hookSpecificOutput.permissionDecision, "deny");
});

check("format-on-edit is a no-op without prettier", () => {
  assert.equal(runHook("format-on-edit.mjs", { cwd: kit, tool_input: { file_path: path.join(kit, "CLAUDE.md") } }).status, 0);
});

const { decide } = await import(pathToFileURL(path.join(hooks, "stop-tests-gate.mjs")).href);
check("stop-tests-gate blocks on failure and stops after max blocks", () => {
  assert.deepEqual(decide(false, 0, 3), { block: true, reset: false });
  assert.equal(decide(false, 3, 3).block, false);
  assert.equal(decide(true, 2, 3).block, false);
});

console.log(failures ? `\n${failures} check(s) failed` : "\nKit verified.");
process.exit(failures ? 1 : 0);
