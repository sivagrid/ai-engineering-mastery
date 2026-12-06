#!/usr/bin/env node
/**
 * PostToolUse(Edit|Write): run the project's formatter on the edited file only.
 * Uses Prettier if the project has it installed (node_modules/.bin/prettier); otherwise does nothing.
 * Formatting failures are reported as non-blocking (exit 1) so a formatter problem never wedges the session.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { normalizePath, readInput } from "./lib.mjs";

export const FORMATTABLE = /\.(ts|tsx|js|mjs|cjs|jsx|json|md|css|scss|html|ya?ml)$/i;

if (process.argv[1]?.replace(/\\/g, "/").endsWith("format-on-edit.mjs")) {
  const input = readInput();
  const file = normalizePath(input.tool_input?.file_path ?? "");
  const cwd = input.cwd ?? process.cwd();
  const prettier = path.join(cwd, "node_modules", ".bin", process.platform === "win32" ? "prettier.cmd" : "prettier");
  if (!FORMATTABLE.test(file) || !fs.existsSync(file) || !fs.existsSync(prettier)) process.exit(0);
  const r = spawnSync(prettier, ["--write", file], { cwd, encoding: "utf8", shell: process.platform === "win32" });
  if (r.status !== 0) {
    process.stderr.write(`prettier failed on ${file}: ${r.stderr}`);
    process.exit(1);
  }
  process.exit(0);
}
