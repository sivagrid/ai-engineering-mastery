#!/usr/bin/env node
/** PreToolUse (matcher: Edit|Write) — keep Claude out of files that must only change through review. */
import { normalizePath, preToolDecision, readInput } from "./lib.mjs";

export const PROTECTED = [
  { re: /(^|\/)\.env(\.[^/]*)?$/, why: "environment/secrets file" },
  { re: /(^|\/)migrations\//, why: "database migrations are append-only and reviewed by the DBA" },
  { re: /(^|\/)package-lock\.json$/, why: "lockfile — change it via npm install" },
  { re: /(^|\/)\.claude\/settings\.json$/, why: "team Claude Code settings — edit by hand and review" },
];

export function protectedReason(filePath = "") {
  const p = normalizePath(filePath);
  return PROTECTED.find(({ re }) => re.test(p))?.why;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("protect-files.mjs")) {
  const input = readInput();
  const file = input.tool_input?.file_path ?? input.tool_input?.path ?? "";
  const why = protectedReason(file);
  if (why) preToolDecision("deny", `${file} is protected (${why}). Explain the change you need instead of editing it.`);
  process.exit(0);
}
