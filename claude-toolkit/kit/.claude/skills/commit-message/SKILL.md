---
description: Writes a conventional commit message for the staged changes. Use when the user asks for a commit message or to commit.
allowed-tools: Bash(git diff *) Bash(git status)
---

## Staged changes

!`git diff --cached --stat`

!`git diff --cached`

Write a commit message:
- Subject: `<type>(<scope>): <imperative summary>` (≤ 72 chars; types: feat, fix, refactor, test, docs, chore, perf)
- Blank line, then 1–4 bullet points explaining *why*, not just what.
- Mention breaking changes with a `BREAKING CHANGE:` footer.
Only output the message; do not run `git commit` unless the user asks.
