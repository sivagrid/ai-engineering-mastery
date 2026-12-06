---
description: Explains a module or file of this repository using the code-assistant MCP server (structure, complexity hot spots, risks). Use when the user asks what a file does or how a part of the code works.
argument-hint: "[file]"
allowed-tools: Read mcp__code-assistant__explain_file mcp__code-assistant__analyze_repo
---

Explain `$ARGUMENTS`:
1. Call `mcp__code-assistant__analyze_repo` once to see where the file sits (dependencies, complexity).
2. Call `mcp__code-assistant__explain_file` for the file, then read the code for any function with complexity > 5.
3. Answer with: purpose, key functions (with line numbers), data flow, risks/TODOs, and one suggestion to simplify.
