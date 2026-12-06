# The Extensibility Model

Claude Code is customisable at several layers. Choosing the right one is half the skill.

| Mechanism | What it is | Loaded | Deterministic? | Best for |
|---|---|---|---|---|
| **CLAUDE.md / rules** | Always-on instructions | Every session (rules: when paths match) | No (model follows) | Project facts, conventions |
| **Skills** | Packaged instructions + resources + scripts | Description at start; body on demand | No, but scripts are | Repeatable workflows and expertise |
| **Commands** (legacy) | Single-file prompts in `.claude/commands/` | On `/name` | No | Simple saved prompts (prefer skills) |
| **Subagents** | Specialists with own prompt, tools, model, **context** | When delegated | No | Isolation, parallelism, least privilege |
| **Hooks** | Your code at lifecycle events | On events | **Yes** | Guardrails, formatting, logging, context injection |
| **MCP servers** | External tools and data | At session start | Tools run your code | Integrations (Book 08) |
| **Plugins** | Bundles of all of the above | When enabled | — | Sharing across teams and repos |

```mermaid
flowchart TB
  subgraph Session[Claude Code session]
    CTX[Context window]
  end
  MEM[CLAUDE.md + rules] -->|always| CTX
  SK[Skills] -->|descriptions always; body when relevant| CTX
  SA[Subagents] -->|separate context; results only| CTX
  HK[Hooks] -->|deterministic: allow/deny, inject, feedback| Session
  MCP[MCP servers] -->|tools/resources| CTX
  PL[Plugins] --> SK & SA & HK & MCP
```

**Rules of thumb**

- *Must always happen* (block secrets, run the formatter): **hook**.
- *Facts Claude always needs*: **CLAUDE.md** (short) or path-scoped **rules**.
- *A workflow or expertise needed sometimes*: **skill**.
- *Work that would pollute the main context, needs different permissions, or should run in parallel*: **subagent**.
- *External systems*: **MCP**.
- *Share any of these*: **plugin**.

> Verified against https://code.claude.com/docs on 2026-12-06 (Claude Code v2.1.x). Field lists and behaviours
> change. See `docs/references/claude-verified-facts.md` and re-check the docs.

# Skills

A skill is a folder with a `SKILL.md` file: YAML frontmatter plus Markdown instructions, optionally with supporting
files and scripts.

## Locations

| Scope | Path | Invoked as |
|---|---|---|
| Personal | `~/.claude/skills/<name>/SKILL.md` | `/<name>` |
| Project | `.claude/skills/<name>/SKILL.md` (commit to share) | `/<name>` |
| Plugin | `<plugin>/skills/<name>/SKILL.md` | `/<plugin>:<name>` |
| Enterprise | Managed settings directory | `/<name>` |

Name collisions resolve enterprise > personal > project. Project skills are also discovered in parent directories
up to the repo root, and in nested `.claude/skills` folders for sessions started below them.

## Progressive disclosure

```mermaid
sequenceDiagram
  participant CC as Claude Code
  participant M as Model context
  CC->>M: session start: every skill's name + description (cheap)
  Note over M: user asks "is this migration safe?"
  M->>CC: decides sql-safety-check is relevant
  CC->>M: load full SKILL.md body
  M->>CC: run scripts/check-sql.mjs (output only enters context)
  M->>CC: read guidelines.md only if needed
```

Because only descriptions load up front, you can install many skills cheaply. That makes the **description the
most important line** you write.

## Frontmatter reference (selection)

| Field | Meaning |
|---|---|
| `name` | Command name (defaults to the folder name); kebab-case |
| `description` | What it does **and when to use it**. Claude decides auto-invocation from this |
| `when_to_use` | Extra trigger context appended to the description (listing truncates the pair at 1,536 chars) |
| `argument-hint` | Autocomplete hint, e.g. `[issue-number]` |
| `arguments` | Named positional arguments for `$name` substitution |
| `disable-model-invocation` | `true`: only a human can run it (`/name`) — use for side effects |
| `user-invocable` | `false`: hidden from the `/` menu; only Claude invokes it |
| `allowed-tools` | Tools usable without permission prompts while the skill is active |
| `disallowed-tools` | Tools removed while the skill is active |
| `model`, `effort` | Model and effort for the turn when run via `/name` |
| `context: fork` + `agent` | Run the skill in a forked subagent (e.g. `Explore`) |
| `paths` | Globs that activate the skill when matching files are involved |
| `hooks` | Hooks scoped to the skill |

Unknown fields are ignored silently, and a YAML syntax error makes the skill load **with no fields**. That's why
project 13 includes a validator.

## Substitutions and dynamic context

| Placeholder | Expands to |
|---|---|
| `$ARGUMENTS` | Full argument string |
| `$0`, `$1`, … / `$ARGUMENTS[N]` | Positional arguments (0-based) |
| `$name` | Named argument from `arguments` |
| `${CLAUDE_SKILL_DIR}` | The skill's directory (reference bundled scripts/templates) |
| `${CLAUDE_PROJECT_DIR}`, `${CLAUDE_SESSION_ID}` | Project root, session id |

A line containing `` !`git log --oneline -30` `` runs the command when the skill loads and inlines its output.
Project 13's `release-notes` and `pr-description` skills use this to start from real repository state.

## A well-designed skill

```markdown
---
description: Checks SQL migrations and queries for dangerous operations (locking DDL, missing WHERE, destructive
  statements) before they run. Use when the user writes or reviews SQL, migrations, or asks if a query is safe for production.
allowed-tools: Read Glob Bash(node *)
---

# SQL safety check
1. Collect the SQL: the files the user names, or `migrations/**/*.sql` changed in the current diff.
2. Run the bundled checker on each file and read its JSON output:
   `node ${CLAUDE_SKILL_DIR}/scripts/check-sql.mjs <file.sql>`
3. For each finding, explain the production risk and propose a safer alternative.
4. If the checker finds nothing, still review manually for long transactions and missing indexes.
```

Why it works: the description contains trigger phrases; the steps are concrete; deterministic logic lives in a
script; and tool permissions are pre-approved narrowly.

## Skills vs commands

`.claude/commands/<name>.md` files still work and support most of the same frontmatter. Skills and commands are
merged, and a skill wins on a name clash. Prefer skills: they support supporting files and progressive disclosure.

# Advanced Skills

## Bundled scripts

Scripts in a skill folder are **executed, not loaded**. Their code never enters the context, only their output.
Use them for anything that must be exact: linting, parsing, calculations, format conversion, file generation.

- Keep scripts dependency-free, or document requirements.
- Print machine-readable output (JSON) that the skill tells Claude how to interpret.
- Exit non-zero on blocking findings (project 13's `check-sql.mjs` exits 1 on blockers).

## Supporting files and size

Keep `SKILL.md` under ~500 lines. Link reference material (`[guidelines.md](guidelines.md)`) so Claude reads it only
when needed. Project 13's validator checks that linked files exist.

## Invocation control

| Goal | Setting |
|---|---|
| Only humans may trigger it (writes, deploys, messages) | `disable-model-invocation: true` |
| Background capability Claude uses, not a menu item | `user-invocable: false` |
| Heavy exploration without filling the main context | `context: fork`, `agent: Explore` |
| Activate only for certain files | `paths: ["migrations/**"]` |

## Agent Skills beyond Claude Code

Skills are an open format used across Claude products:

- **Claude apps:** upload or enable skills in claude.ai (availability by plan); Anthropic ships built-in document skills.
- **Claude API:** attach skills to a Messages request through the code execution container
  (`container: { skills: [...] }` with the code execution tool), and manage custom skills with the Skills API
  (`/v1/skills`, now out of beta). See *Using Agent Skills with the API* in References.
- **Claude Agent SDK and Managed Agents** load skills too.

Write a skill once, and it can serve your terminal, your chat app and your API agents.

## Security of skills

Skills can run scripts and pre-approve tools. Treat third-party skills like third-party code: read `SKILL.md` and
every script before installing, prefer `disable-model-invocation: true` for anything with side effects, and keep
`allowed-tools` narrow (`Bash(node *)`, not `Bash`).

# Subagents

A subagent is a specialist assistant with its **own system prompt, tool set, model and context window**. The main
session delegates a task and receives only the result.

## Why subagents

| Benefit | Example |
|---|---|
| Context isolation | A codebase search reads 40 files; only a 20-line summary returns |
| Specialisation | A security auditor with a focused prompt and checklist |
| Least privilege | Reviewers get `Read, Grep, Glob`, never `Edit` |
| Cost control | Docs writer on Haiku; architect on Opus |
| Parallelism | Three reviewers run at once |
| Fresh eyes | The reviewer didn't write the code |

## File format

```markdown
---
name: security-auditor
description: Read-only security reviewer for web services (...). Use for security reviews and before releasing
  features that handle user input, auth, files or payments.
tools: Read, Grep, Glob
model: opus
effort: high
color: red
---

You are an application security engineer performing a code-level review. You cannot run commands or edit files.
Check systematically: ... Report each finding with title, severity, file:line, exploit scenario, remediation.
```

Required: `name`, `description`. The body is the system prompt. Other fields: `tools`, `disallowedTools` (omit
`tools` to inherit everything), `model` (`sonnet | opus | haiku | fable | inherit | <model id>`), `permissionMode`,
`maxTurns`, `skills` (preloaded skills), `mcpServers`, `hooks`, `memory` (`user | project | local`), `background`,
`effort`, `isolation: worktree`, `color`, `initialPrompt`.

## Locations and priority

managed settings > `--agents` CLI JSON > `.claude/agents/` (project) > `~/.claude/agents/` (user) > plugin `agents/`.

```bash
claude --agents '{"code-reviewer":{"description":"Expert reviewer. Use proactively after code changes.","prompt":"You are a senior reviewer...","tools":["Read","Grep","Glob","Bash"],"model":"sonnet"}}'
```

Project 14 generates this JSON from Markdown files (`npm run agents:json`), so the files stay the single source of truth.

## Built-in subagents

`Explore` (fast, read-only codebase search), `Plan` (read-only research in plan mode), `general-purpose`, and helpers
such as `claude-code-guide` and `web-fetch`. Use Explore for "find where X is implemented" questions to protect the
main context.

## Orchestration patterns

```mermaid
flowchart LR
  A[architect<br/>plan] --> I[main session<br/>implements]
  I --> T[test-writer]
  I --> R1[code-reviewer]
  I --> R2[security-auditor]
  T & R1 & R2 --> I2[main session<br/>fixes & merges findings]
```

- **Pipeline:** plan → implement → test → review → docs.
- **Fan-out review:** several read-only reviewers in parallel on the same diff.
- **Debug delegation:** failing test → debugger subagent → root cause + fix.
- **Research fan-out:** several Explore agents each investigate one area.

Tips: write descriptions with explicit triggers ("Use proactively after…"); keep prompts procedural (steps, output
format); give each agent the minimum tools; never let the writer be the only reviewer.
