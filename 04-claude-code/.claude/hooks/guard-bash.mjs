#!/usr/bin/env node
/**
 * PreToolUse (matcher: Bash) — deny dangerous shell commands before they run.
 * Defence in depth on top of permission rules: rules match command prefixes, this script can inspect
 * the whole command line (pipes, chained commands, flags).
 */
import { preToolDecision, readInput } from "./lib.mjs";

export const DANGEROUS = [
  { re: /\brm\s+-[a-z]*r[a-z]*f?[a-z]*\s+(\/|~|\*|\.)(\s|$)/i, why: "recursive delete of a root/home/wildcard path" },
  { re: /\bgit\s+push\b[^|;&]*(?:--force(?!-with-lease)\b|\s-f\b)/i, why: "force push (use --force-with-lease after review)" },
  { re: /\bgit\s+reset\s+--hard\b/i, why: "hard reset discards work" },
  { re: /\b(curl|wget)\b[^|]*\|\s*(sudo\s+)?(sh|bash|zsh|pwsh|powershell)\b/i, why: "piping a download into a shell" },
  { re: /\bcat\b[^|;&]*\.env(\.|\s|$)/i, why: "printing secrets from .env" },
  { re: /\b(drop\s+database|drop\s+table|truncate\s+table)\b/i, why: "destructive SQL" },
  { re: /\bnpm\s+publish\b/i, why: "publishing packages requires a human" },
];

export function evaluate(command = "") {
  for (const { re, why } of DANGEROUS) if (re.test(command)) return why;
  return undefined;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("guard-bash.mjs")) {
  const input = readInput();
  const command = input.tool_input?.command ?? "";
  const why = evaluate(command);
  if (why) preToolDecision("deny", `Blocked by guard-bash hook: ${why}. Command: ${command.slice(0, 200)}`);
  process.exit(0); // no opinion -> normal permission flow continues
}
