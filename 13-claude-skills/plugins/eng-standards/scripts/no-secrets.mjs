#!/usr/bin/env node
/** PreToolUse(Write|Edit): block writes that contain something that looks like a credential. */
import fs from "node:fs";

const SECRET = /(sk-ant-[A-Za-z0-9_-]{10,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|-----BEGIN (RSA |EC )?PRIVATE KEY-----)/;
export function findSecret(text = "") {
  return text.match(SECRET)?.[0];
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("no-secrets.mjs")) {
  const input = JSON.parse(fs.readFileSync(0, "utf8") || "{}");
  const text = [input.tool_input?.content, input.tool_input?.new_string].filter(Boolean).join("\n");
  const hit = findSecret(text);
  if (hit) {
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: `Refusing to write what looks like a secret (${hit.slice(0, 8)}…). Use an environment variable or the vault.` } }));
  }
  process.exit(0);
}
