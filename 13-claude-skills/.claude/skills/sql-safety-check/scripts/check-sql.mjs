#!/usr/bin/env node
/** Deterministic SQL lint used by the sql-safety-check skill. Usage: node check-sql.mjs file.sql  -> JSON findings */
import fs from "node:fs";

export const RULES = [
  { id: "delete-without-where", severity: "blocker", re: /\bdelete\s+from\s+[\w."]+\s*(;|$)/im, message: "DELETE without WHERE removes every row" },
  { id: "update-without-where", severity: "blocker", re: /\bupdate\s+[\w."]+\s+set\s+(?:(?!\bwhere\b)[\s\S])*?;/im, message: "UPDATE without WHERE changes every row" },
  { id: "drop-table", severity: "blocker", re: /\bdrop\s+table\b/i, message: "DROP TABLE is irreversible" },
  { id: "truncate", severity: "blocker", re: /\btruncate\b/i, message: "TRUNCATE removes all rows and takes an ACCESS EXCLUSIVE lock" },
  { id: "index-not-concurrent", severity: "major", re: /\bcreate\s+(unique\s+)?index\s+(?!concurrently)/i, message: "CREATE INDEX without CONCURRENTLY blocks writes on large tables" },
  { id: "not-null-without-default", severity: "major", re: /\badd\s+column\s+[\w"]+\s+[\w()]+\s+not\s+null(?![\s\S]*?\bdefault\b)/i, message: "Adding a NOT NULL column without DEFAULT fails on non-empty tables" },
  { id: "column-type-change", severity: "major", re: /\balter\s+column\s+[\w"]+\s+(set\s+data\s+)?type\b/i, message: "Changing a column type may rewrite the table under lock" },
];

export function checkSql(sql) {
  const findings = [];
  for (const rule of RULES) {
    const m = sql.match(rule.re);
    if (m) findings.push({ rule: rule.id, severity: rule.severity, message: rule.message, line: sql.slice(0, m.index).split("\n").length });
  }
  return findings;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("check-sql.mjs")) {
  const file = process.argv[2];
  if (!file || !fs.existsSync(file)) {
    console.error("usage: node check-sql.mjs <file.sql>");
    process.exit(2);
  }
  const findings = checkSql(fs.readFileSync(file, "utf8"));
  console.log(JSON.stringify({ file, findings }, null, 2));
  process.exit(findings.some((f) => f.severity === "blocker") ? 1 : 0);
}
