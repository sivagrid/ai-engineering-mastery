#!/usr/bin/env node
/**
 * Headless code review with Claude Code print mode (`claude -p`), suitable for CI.
 * Pipes `git diff` into Claude with read-only tools and a turn limit, asks for JSON output.
 *
 *   node scripts/headless-review.mjs            # review uncommitted changes
 *   node scripts/headless-review.mjs main       # review diff against main
 *   node scripts/headless-review.mjs --dry-run  # print the command without running it
 *
 * Flags used (verified 2026-12-06, https://code.claude.com/docs/en/cli-reference):
 *   -p, --output-format json, --model, --allowedTools, --max-turns, --append-system-prompt
 */
import { execFileSync, spawnSync } from "node:child_process";

export function buildArgs({ model = process.env.CLAUDE_REVIEW_MODEL || "sonnet" } = {}) {
  return [
    "-p",
    "Review the git diff provided on stdin. Report bugs, missing tests and security issues only — no style nits. " +
      'Respond with JSON: {"summary": string, "findings": [{"file": string, "line": number, "severity": "high"|"medium"|"low", "issue": string, "suggestion": string}]}',
    "--output-format", "json",
    "--model", model,
    "--max-turns", "5",
    "--allowedTools", "Read", "Grep", "Glob", "Bash(git diff *)",
    "--append-system-prompt", "You are a strict senior reviewer for a TypeScript codebase. Follow CLAUDE.md conventions.",
  ];
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("headless-review.mjs")) {
  const dryRun = process.argv.includes("--dry-run");
  const base = process.argv.slice(2).find((a) => !a.startsWith("--"));
  const args = buildArgs();
  if (dryRun) {
    console.log(`git diff ${base ?? ""} | claude ${args.map((a) => (a.includes(" ") ? JSON.stringify(a) : a)).join(" ")}`);
    process.exit(0);
  }
  const diff = execFileSync("git", ["diff", ...(base ? [base] : [])], { encoding: "utf8" });
  if (!diff.trim()) {
    console.log("No changes to review.");
    process.exit(0);
  }
  const result = spawnSync("claude", args, { input: diff, encoding: "utf8", shell: process.platform === "win32" });
  if (result.error || result.status === null) {
    console.error("Could not run `claude`. Install Claude Code (https://code.claude.com/docs) and sign in with `claude auth login`.");
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(result.stderr);
    process.exit(result.status);
  }
  // --output-format json wraps the run in an envelope; the model's answer is in `result`.
  const envelope = JSON.parse(result.stdout);
  console.log(envelope.result ?? result.stdout);
}
