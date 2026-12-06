# Interview Questions and Answers

**1. What makes Claude Code different from IDE autocomplete?**
It is an agent: it plans, reads and searches the repository, runs commands and tests, edits multiple files and
iterates on feedback within permission rules. Autocomplete predicts the next few tokens at the cursor.

**2. What belongs in CLAUDE.md?**
Commands to build and test, architecture landmarks, non-obvious conventions, workflow rules and known pitfalls. Keep
it under ~200 lines, free of contradictions, and move specialised guidance into `.claude/rules/` or skills.

**3. Explain the settings precedence.**
Managed > command-line `--settings` > `.claude/settings.local.json` > `.claude/settings.json` > `~/.claude/settings.json`.
Lists such as permission rules merge across files.

**4. Permission rules vs hooks — when do you use each?**
Rules are declarative, cheap pattern matches on tool + specifier (allow/ask/deny). Hooks are code: they inspect the
full input (whole command lines, file contents), run checks, inject context and give feedback. Use rules first and
hooks for anything needing logic. Neither is a substitute for sandboxing and least-privilege credentials.

**5. How would you stop Claude from editing database migrations?**
A `deny` rule `Edit(./migrations/**)` plus a `PreToolUse` hook on `Edit|Write` that denies matching paths with a reason,
and a line in CLAUDE.md explaining why.

**6. What does exit code 2 mean for a hook?**
A blocking error on events that can block (e.g. `PreToolUse`, `UserPromptSubmit`, `Stop`). stderr is fed to Claude as
the reason. Other non-zero codes are non-blocking errors.

**7. How do you run Claude Code in CI safely?**
Print mode with explicit `--allowedTools`, `--max-turns` and `--max-budget-usd`, an ephemeral container, minimal
token scopes, JSON output for parsing, no bypass mode with real credentials, and human review of any changes.

**8. Explain project vs local vs user MCP scope.**
`project` → `.mcp.json`, committed and shared. `local` (default) → this project, private, in `~/.claude.json`.
`user` → all your projects. Precedence: local > project > user.

**9. How do you work on three features in parallel?**
One session per feature in separate git worktrees (`claude -w name`) or background sessions, each with a precise brief
and non-overlapping files. Review each diff before merging.

**10. The session is slow and expensive — what do you check?**
`/context` for bloat (huge files, many MCP tools, long history), `/clear` between tasks, `/compact`, a lighter model or
effort for routine work, subagents for wide searches, and a leaner CLAUDE.md.

**11. Why does TDD work especially well with Claude Code?**
Tests are an objective, executable definition of done. Claude can run them, see failures and iterate without human
judgement on every step, and the tests guard against regressions afterwards.

**12. What is plan mode for?**
Read-only exploration and planning before edits. You review and correct the plan cheaply before any code changes.

# Exercises and Solutions

## Exercise 1 — Onboard a repo
Run `/init` in one of your own repositories. Trim the generated CLAUDE.md to under 80 lines of high-value content.
**Checklist:** commands, architecture map, three to five non-obvious conventions, workflow rules. Nothing Claude can
learn by reading `package.json` in two seconds.

## Exercise 2 — Commit-message hook
Write a `PreToolUse` hook (matcher `Bash`) that denies `git commit` without a `ABC-123:` ticket prefix.
**Solution sketch:**

```js
const cmd = input.tool_input?.command ?? "";
const m = cmd.match(/git\s+commit\b.*-m\s+["']([^"']*)/);
if (m && !/^[A-Z]+-\d+:/.test(m[1])) preToolDecision("deny", "Commit messages must start with a ticket id, e.g. ABC-123: ...");
```

Add tests like project 04's `hooks.test.ts`.

## Exercise 3 — Fix the known bug
In `04-claude-code`, run `/fix-bug orders of exactly $50.00 still pay shipping`.
**Expected:** a new failing test at the boundary (`unitPrice: 5000`), a change from `>` to `>=`, green tests, and a
short report.

## Exercise 4 — Headless review in GitHub Actions
Create a workflow that runs on pull requests, installs Claude Code, runs `scripts/headless-review.mjs origin/main` and
posts the JSON findings as a PR comment. Use a repository secret for authentication and set `--max-turns`.

## Exercise 5 — MCP server for your docs
After project 11, register its server with `claude mcp add --scope project` and ask Claude a question that requires
the knowledge base. Check that `.mcp.json` contains no secrets.

## Exercise 6 — Parallel worktrees
Create two worktree sessions: one adds input validation to `pricing.ts`, the other adds a `formatReceipt` function.
Merge both and resolve any conflicts. Record what you'd do differently in the briefs.

# References

Last verified 2026-12-06 (Claude Code v2.1.x).

| Topic | URL |
|---|---|
| Documentation home | https://code.claude.com/docs |
| CLI reference | https://code.claude.com/docs/en/cli-reference |
| Commands | https://code.claude.com/docs/en/commands |
| Memory (CLAUDE.md) | https://code.claude.com/docs/en/memory |
| Settings | https://code.claude.com/docs/en/settings |
| Permissions | https://code.claude.com/docs/en/permissions |
| Hooks | https://code.claude.com/docs/en/hooks |
| Skills | https://code.claude.com/docs/en/skills |
| Subagents | https://code.claude.com/docs/en/sub-agents |
| MCP | https://code.claude.com/docs/en/mcp |
| Model configuration | https://code.claude.com/docs/en/model-config |
| Plugins reference | https://code.claude.com/docs/en/plugins-reference |
| GitHub Action | https://github.com/anthropics/claude-code-action |
| Best practices (engineering blog) | https://www.anthropic.com/engineering/claude-code-best-practices |
