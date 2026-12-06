---
description: Checks SQL migrations and queries for dangerous operations (locking DDL, missing WHERE, destructive statements) before they run. Use when the user writes or reviews SQL, migrations, or asks if a query is safe for production.
allowed-tools: Read Glob Bash(node *)
---

# SQL safety check

1. Collect the SQL: the files the user names, or `migrations/**/*.sql` changed in the current diff.
2. Run the bundled checker on each file and read its JSON output:
   `node ${CLAUDE_SKILL_DIR}/scripts/check-sql.mjs <file.sql>`
3. For each finding, explain the production risk in one sentence and propose a safer alternative
   (e.g. `CREATE INDEX CONCURRENTLY`, batched `UPDATE ... WHERE id BETWEEN`, add-nullable-then-backfill).
4. If the checker finds nothing, still review manually for long-running transactions and missing indexes.

The script is deterministic and runs locally; its code is not loaded into context — only its output.
