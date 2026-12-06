# Commands and Skills

Custom slash commands and skills package your workflows. Book 10 covers skills in depth; this chapter is what you need
day to day.

- A **skill** is a folder with `SKILL.md` (YAML frontmatter + instructions) in `.claude/skills/<name>/` (project) or
  `~/.claude/skills/<name>/` (personal). You invoke it as `/<name>`, and Claude can also load it automatically when the
  `description` matches the task.
- **Legacy commands** in `.claude/commands/<name>.md` still work. Skills and commands are merged; a skill wins on a
  name clash. Prefer skills for new work.

```markdown
---
description: Reproduce-then-fix workflow for a reported bug. Use when the user reports a bug or asks to fix an issue.
argument-hint: "[bug description]"
allowed-tools: Read Grep Glob Bash(npm test) Bash(npx vitest *)
---
# Fix a bug test-first
Bug report: $ARGUMENTS
1. Locate the code and state the root-cause hypothesis.
2. Write a failing test and run it.
3. Make the smallest fix; run `npm test` and `npm run typecheck`.
4. Report root cause, fix and test name.
```

Useful frontmatter: `description` (when to use it), `argument-hint`, `allowed-tools` (no prompts while active),
`disable-model-invocation: true` (only you can trigger it, e.g. `/deploy`), `model`, `effort`, `context: fork` (run in
a forked subagent). Substitutions include `$ARGUMENTS`, `$0`/`$1`… and `${CLAUDE_SKILL_DIR}`. A line like
`` !`git diff HEAD` `` injects command output into the skill when it loads.

# MCP in Claude Code

The Model Context Protocol connects Claude Code to external tools and data: issue trackers, databases, browsers,
internal APIs (Book 08).

```bash
# Remote HTTP server (recommended for remote servers)
claude mcp add --transport http docs https://mcp.example.com/mcp --header "Authorization: Bearer $TOKEN"
# Local stdio server; everything after -- is the server command
claude mcp add --env KB_DIR=./data --scope project kb -- node 11-mcp-servers/dist/stdio.js
claude mcp list            # health status
claude mcp get kb
claude mcp remove kb
```

| Scope | Stored in | Shared |
|---|---|---|
| `local` (default) | `~/.claude.json` (this project) | No |
| `project` | `.mcp.json` in the repo | Yes, committed |
| `user` | `~/.claude.json` (all projects) | No |

`.mcp.json` supports environment expansion with `${VAR}` and `${VAR:-default}`, so secrets stay out of git:

```json
{
  "mcpServers": {
    "kb": { "command": "node", "args": ["dist/stdio.js"], "env": { "KB_DIR": "${KB_DIR:-./data}" } },
    "tracker": { "type": "http", "url": "${TRACKER_URL}/mcp", "headers": { "Authorization": "Bearer ${TRACKER_TOKEN}" } }
  }
}
```

Inside a session, `/mcp` shows status, handles OAuth for remote servers, and can reconnect or disable servers. Tools
appear as `mcp__<server>__<tool>` and can be used in permission rules. SSE transport is deprecated in favour of HTTP.

# Hooks Overview

Hooks are your code running at lifecycle points. Unlike instructions, they are **deterministic**: a hook that blocks
`rm -rf` always blocks it.

```json
{
  "hooks": {
    "PreToolUse": [
      { "matcher": "Bash", "hooks": [{ "type": "command", "command": "node \"${CLAUDE_PROJECT_DIR}/.claude/hooks/guard-bash.mjs\"", "timeout": 10 }] }
    ],
    "PostToolUse": [
      { "matcher": "Edit|Write", "hooks": [{ "type": "command", "command": "node \"${CLAUDE_PROJECT_DIR}/.claude/hooks/post-edit-quality.mjs\"" }] }
    ]
  }
}
```

| Event | Typical use |
|---|---|
| `SessionStart` | Inject context (git status, ticket details); stdout becomes context |
| `UserPromptSubmit` | Add context or block prompts (e.g. secrets pasted by mistake) |
| `PreToolUse` | Allow, deny or ask before a tool runs (guardrails) |
| `PostToolUse` | Format, lint or test after edits; feed problems back |
| `Stop` / `SubagentStop` | Verify completion criteria before Claude stops |
| `PreCompact`, `SessionEnd`, `Notification` | Archiving, cleanup, desktop notifications |

Protocol: JSON on stdin (`session_id`, `cwd`, `hook_event_name`, `tool_name`, `tool_input`, …). Exit `0` means success,
and stdout is parsed if it is one JSON object. Exit `2` blocks on blocking events, with stderr as the reason. Structured
output includes `hookSpecificOutput.permissionDecision` (`allow|deny|ask|defer`) for `PreToolUse`, and
`decision: "block"` + `reason` for events like `PostToolUse` and `Stop`. Handler types: `command`, `http`, `mcp_tool`,
`prompt`, `agent`. Project 04 implements and unit-tests five hooks; Book 10 goes deeper.

# Headless Mode and CI

Print mode (`-p`) runs one task non-interactively, which makes it scriptable and CI-friendly.

```bash
claude -p "Summarise the changes in this diff" < diff.txt
cat logs.txt | claude -p "Find the root cause of the first error"
claude -p "Review the staged changes" \
  --output-format json \             # or stream-json
  --model sonnet --max-turns 5 \
  --allowedTools "Read" "Grep" "Glob" "Bash(git diff *)" \
  --append-system-prompt "Report only bugs and security issues."
```

| Flag | Purpose |
|---|---|
| `--output-format text\|json\|stream-json` | Machine-readable results (`json` wraps the answer with metadata) |
| `--json-schema '<schema>'` | Validated JSON output matching a schema |
| `--max-turns`, `--max-budget-usd` | Bound runtime and spend |
| `--allowedTools` / `--disallowedTools` / `--tools` | Pre-approve, deny or restrict tools |
| `--permission-mode` | e.g. `plan` for read-only analysis |
| `--mcp-config`, `--strict-mcp-config` | Use only specific MCP servers |
| `--no-session-persistence` | Don't save the session |

For GitHub, `/install-github-app` sets up the Claude GitHub App and Actions integration
(https://github.com/anthropics/claude-code-action). For custom agents in your own code, use the **Claude Agent SDK**
(`@anthropic-ai/claude-agent-sdk`), which packages the Claude Code harness as a library (Book 09).

**CI safety:** run in an ephemeral container, give the job a token with minimal scopes, restrict tools explicitly,
set `--max-turns`/`--max-budget-usd`, and never use `bypassPermissions` with production credentials.

# Engineering Workflows

## Explore → Plan → Code → Commit

```mermaid
flowchart LR
  E[Explore<br/>read relevant files<br/>no edits yet] --> P[Plan<br/>plan mode / written plan<br/>you review]
  P --> C[Code<br/>implement in small steps<br/>run tests each step]
  C --> V[Verify<br/>tests · typecheck · run app]
  V --> CM[Commit / PR<br/>Claude writes message]
```

Asking Claude to read and plan before coding dramatically improves results on non-trivial tasks. Save complex plans
to a file (`PLAN.md`) so they survive `/clear` and compaction.

## Test-driven development

1. Ask Claude to write tests for the desired behaviour. Make it explicit that this is TDD and the implementation
   doesn't exist yet.
2. Run them and confirm they fail.
3. Commit the tests.
4. Ask for an implementation that passes the tests without modifying them.
5. Iterate until green, and commit.

Tests give Claude an objective target. That's the single biggest lever for reliable agentic coding.

## Code review

- `/review` (alias of `/code-review`) reviews your current diff, a branch or a PR at a chosen depth.
- A dedicated reviewer **subagent** with read-only tools (Book 10) gives a fresh context, which helps it catch the
  writer's blind spots.
- Headless review in CI (project 04 `scripts/headless-review.mjs`).

## Debugging

1. Paste the exact error, stack trace or failing test output (or `@` the log file).
2. Ask for hypotheses ranked by likelihood **before** changes.
3. Have Claude add targeted logging or a reproduction test.
4. Fix the root cause, keep the reproduction test, and remove temporary logging.

`claude-toolkit/12-debugging-workflows.md` has prompt templates.

## Working with unfamiliar codebases

Ask: "Give me a tour of this repo: entry points, main modules, data flow, how tests run." Then ask focused follow-ups
("Trace what happens when POST /orders is called"). Use the Explore subagent to search broadly without filling the
main context.

# Parallel Development

Run several Claude sessions at once on independent tasks:

- **Git worktrees:** `claude -w feature-a` starts a session in an isolated worktree (under `.claude/worktrees/`). Each
  session has its own working directory and branch, so they don't trample each other's files.
- **Background sessions:** `claude --bg "investigate the flaky test"` starts a background agent. `claude agents`
  shows agent view, and `claude attach <id>`, `claude logs <id>` and `claude stop <id>` manage sessions.
- **Subagents** within one session parallelise research and review (Book 10).

Rules: split work so tasks don't touch the same files, give each session a precise brief and a definition of done,
and review each branch's diff before merging. `claude-toolkit/13-parallel-development-workflows.md` has a playbook.

# Context and Cost Management

- `/clear` between unrelated tasks. Stale context costs tokens and confuses the model.
- `/compact Focus on the API changes` before context fills; long plans go to files.
- `/context` shows what is consuming the window (MCP tool definitions can be large; disable unused servers).
- Keep CLAUDE.md lean; move specialised guidance into path-scoped rules or skills, which load only when relevant.
- Delegate wide searches to subagents so only summaries return to the main context.
- Choose model and effort per task: `sonnet` or lower effort for routine edits, `opus` for design and hard bugs,
  `opusplan` to plan with Opus and execute with Sonnet.
- Watch `/usage`. In CI, set `--max-turns` and `--max-budget-usd`.

## Key takeaways

- Give Claude context (CLAUDE.md, rules), a way to verify (tests) and guardrails (permissions, hooks).
- Explore → plan → code → verify; use TDD for objective targets.
- Use print mode for automation, worktrees for parallel work, and `/clear`, `/compact` and subagents to manage context and cost.
