# 14 · Claude Subagents — A Specialist Team for Claude Code

> Companion to **Book 10** (chapters Subagents, Hooks, Design Patterns). Format verified against
> https://code.claude.com/docs/en/sub-agents on 2026-12-06 (Claude Code v2.1.x).

## Problem statement

One long Claude Code session that explores, implements, tests, reviews and documents fills its context window and
reviews its own work with the same blind spots. **Subagents** are specialists with their own system prompt, tool
set, model and **separate context window**. The main session delegates to them and receives only their results.
This project provides a vetted library of seven subagents, a validator that enforces team policies (e.g. reviewers
must be read-only), a generator for the `--agents` CLI JSON format, and orchestration recipes.

## Learning objectives

1. Write subagent files: required `name`/`description`; `tools`, `model`, `permissionMode`, `effort`, `color`.
2. Design descriptions that trigger delegation ("Use proactively after…").
3. Apply least privilege: read-only reviewers, write access only where needed.
4. Choose models per role (Opus for architecture/security, Sonnet for review/tests, Haiku for docs).
5. Generate session-scoped agents with `claude --agents '<json>'` for CI and experiments.
6. Orchestrate: sequential pipelines, parallel reviews, and fresh-context verification.

## Architecture

```mermaid
flowchart TB
  MAIN[Main Claude Code session<br/>orchestrator] -->|plan| ARCH[architect · opus · read-only · plan mode]
  MAIN -->|implement| MAIN
  MAIN -->|tests| TW[test-writer · sonnet · write]
  MAIN -->|review in parallel| CR[code-reviewer · sonnet]
  MAIN --> SA[security-auditor · opus · read-only]
  MAIN --> MR[migration-reviewer · sonnet · read-only]
  MAIN -->|fix failures| DBG[debugger · inherit · edit]
  MAIN -->|docs| DW[docs-writer · haiku · write]
  CR & SA & MR -->|findings only| MAIN
```

Each subagent works in its own context; only its final report returns to the main session.

## Technology stack

Claude Code subagents (Markdown + YAML), TypeScript + `yaml` (tooling), Vitest.

## Folder structure

```
14-claude-subagents/
├── .claude/agents/
│   ├── architect.md          # opus, read-only, permissionMode: plan
│   ├── code-reviewer.md      # sonnet, Read/Grep/Glob/Bash
│   ├── security-auditor.md   # opus, effort: high, read-only
│   ├── migration-reviewer.md # sonnet, read-only
│   ├── test-writer.md        # sonnet, can write tests
│   ├── debugger.md           # inherits model, can edit
│   └── docs-writer.md        # haiku, can write docs
├── src/agents.ts             # parse, validate, toCliAgentsJson, parallelReviewCommands
├── src/cli.ts                # list | json | validate | parallel-review
└── test/agents.test.ts       # 8 tests
```

## Environment configuration

None. Optional `AGENTS_DIR` points the CLI at another agents folder (e.g. `~/.claude/agents`).

## Installation & running

```bash
npm install
npm test
npm run agents:list
npm run agents:validate
npm run agents:json > agents.json        # for claude --agents
npm run review:parallel                  # prints a parallel headless review recipe
```

### Use the agents in Claude Code

- Copy `.claude/agents/*.md` into your repo's `.claude/agents/` (team) or `~/.claude/agents/` (personal).
- Claude delegates automatically based on descriptions, or ask explicitly: *"Use the security-auditor subagent on src/auth."*
- Session-only agents without files: `claude --agents "$(cat agents.json)"`.
- `/agents` (current versions) reminds you how to manage agents; `/list-agents` lists running subagents.

## Example output (`npm run agents:list`)

```
│ 'architect'          │ 'opus'    │ 'Read,Grep,Glob'                 │ true     │
│ 'code-reviewer'      │ 'sonnet'  │ 'Read,Grep,Glob,Bash'            │ false    │
│ 'security-auditor'   │ 'opus'    │ 'Read,Grep,Glob'                 │ true     │
│ 'test-writer'        │ 'sonnet'  │ 'Read,Grep,Glob,Write,Edit,Bash' │ false    │
```

## Orchestration recipes

| Recipe | How | Why |
|---|---|---|
| **Plan → implement → verify** | architect produces a plan; main session implements; test-writer and code-reviewer verify | Planning and review happen in fresh contexts |
| **Parallel review** | Ask: "Run code-reviewer, security-auditor and migration-reviewer in parallel on this diff and merge findings" | Independent perspectives, faster |
| **Debug loop** | On a failing test, delegate to debugger with the exact error | Keeps noisy investigation out of the main context |
| **Headless CI** | `npm run review:parallel` prints `claude -p … --agents '<json>'` commands, one per reviewer | Reproducible reviews in CI |
| **Writer/reviewer separation** | Never let the agent that wrote code be its only reviewer | Avoids self-confirmation bias |

## Key design decisions

- **Descriptions say when to delegate** ("Use proactively after writing code"), because that's how Claude chooses a subagent.
- **Least privilege by role**: reviewers and auditors can't write; the validator enforces this team policy.
- **Model per role**: expensive reasoning only where it pays off (architecture, security); Haiku for docs.
- **`--agents` JSON generation** keeps the Markdown files as the single source of truth for both interactive use and CI.
  The JSON uses `prompt` for the body and omits `color`/`experimental`, which the CLI ignores.

## Troubleshooting

| Problem | Fix |
|---|---|
| Claude never delegates | Make the description specific and action-oriented; mention trigger situations |
| Subagent can't do its job | `tools` too restrictive; omit `tools` to inherit all (only for trusted roles) |
| Name collision | Higher-priority location wins (managed > `--agents` > project > user > plugin) |
| Agent file ignored | YAML error or missing `name`/`description`; run `npm run agents:validate` |

## Exercises

1. Add a `perf-reviewer` (read-only) that looks for N+1 queries and unbounded loops; extend the parallel recipe.
2. Give `code-reviewer` a `skills: [api-design-review]` preload (project 13) and compare review quality on an API change.
3. Add `isolation: worktree` to `test-writer` and observe how its edits land on a separate worktree.
4. Add a `SubagentStop` hook (Book 10) that logs each subagent's name and duration to a JSONL file.
5. Write a script that merges the JSON outputs of the parallel review into one de-duplicated Markdown report.
