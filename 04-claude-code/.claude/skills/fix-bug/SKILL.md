---
description: Reproduce-then-fix workflow for a reported bug. Use when the user reports a bug, a failing behaviour, or asks to fix an issue.
argument-hint: "[bug description]"
allowed-tools: Read Grep Glob Bash(npm test) Bash(npx vitest *)
---

# Fix a bug test-first

Bug report: $ARGUMENTS

1. Locate the relevant code with Grep/Glob and read it. State your hypothesis of the root cause in one sentence.
2. Write a **failing** Vitest test in `test/` that reproduces the bug. Run `npx vitest run <file>` and confirm it fails for the expected reason.
3. Make the smallest change in `src/` that makes the test pass. Do not refactor unrelated code.
4. Run `npm test` and `npm run typecheck`.
5. Report: root cause, the fix, the new test name, and the command output summary.
