---
description: Full pre-PR review using the code-assistant MCP server (static bug detection + AI review of the diff) plus suggested tests. Use when the user asks to review changes, check a branch before a PR, or find bugs in the current diff.
allowed-tools: Bash(git diff *) mcp__code-assistant__review_diff mcp__code-assistant__find_bugs mcp__code-assistant__generate_tests mcp__code-assistant__analyze_repo
---

# Pre-PR review

## Current diff

!`git diff HEAD`

## Steps

1. Call `mcp__code-assistant__review_diff` with the diff above (if empty, call `find_bugs` for the files the user names).
2. For every **blocker**, read the code around the line and confirm it is real; drop false positives and say why.
3. For changed files without tests, call `mcp__code-assistant__generate_tests` and propose the test file (do not write it unless asked).
4. Output: verdict, a findings table (severity, file:line, problem, fix), and the proposed tests.
