#!/usr/bin/env node
/**
 * PostToolUse (matcher: Edit|Write) — fast quality feedback after Claude edits a TypeScript file.
 * `decision: "block"` on PostToolUse does not undo the edit; it sends the reason back to Claude so it fixes it.
 */
import fs from "node:fs";
import { normalizePath, readInput } from "./lib.mjs";

export function findIssues(source, filePath) {
  const issues = [];
  const isTest = /\.(test|spec)\.ts$/.test(filePath);
  source.split(/\r?\n/).forEach((line, i) => {
    if (/:\s*any\b|<any>|as any\b/.test(line) && !/eslint-disable|why:/.test(line)) issues.push(`line ${i + 1}: explicit \`any\` — use a precise type or \`unknown\``);
    if (!isTest && /\bconsole\.log\(/.test(line)) issues.push(`line ${i + 1}: console.log in production code — use the logger`);
    if (/\b(it|describe|test)\.only\(/.test(line)) issues.push(`line ${i + 1}: focused test (.only) would skip the rest of the suite`);
  });
  return issues;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("post-edit-quality.mjs")) {
  const input = readInput();
  const file = normalizePath(input.tool_input?.file_path ?? "");
  if (!file.endsWith(".ts") || !fs.existsSync(file)) process.exit(0);
  const issues = findIssues(fs.readFileSync(file, "utf8"), file);
  if (issues.length) {
    process.stdout.write(JSON.stringify({ decision: "block", reason: `Quality check for ${file}:\n- ${issues.join("\n- ")}\nPlease fix these before continuing.` }));
  }
  process.exit(0);
}
