---
description: Produces a concise map of an unfamiliar codebase — entry points, modules, data flow, how to run and test it. Use when the user is new to a repository or asks how the project is structured.
context: fork
agent: Explore
---

Explore the repository read-only and return a summary of at most 40 lines:
1. Purpose (one sentence) and tech stack.
2. How to install, run, test (exact commands from package.json / Makefile / README).
3. Entry points and the main modules with one-line responsibilities (with paths).
4. Data flow for the most important request or job.
5. Where configuration and secrets come from.
6. Three things a new contributor should know (conventions, gotchas).
