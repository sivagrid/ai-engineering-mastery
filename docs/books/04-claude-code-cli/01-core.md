# Introduction and Installation

Claude Code is Anthropic's agentic coding tool. Unlike autocomplete, it works as an **agent** in your repository:
it reads files, searches code, runs commands and tests, edits files, and iterates until the task is done, asking
your permission according to rules you set.

> **Version note.** This book reflects the official docs at https://code.claude.com/docs as verified on 2026-12-06
> (Claude Code v2.1.x). Claude Code ships frequently. Run `claude --version`, check `/release-notes`, and prefer the
> docs when they disagree with this book. Verified details are collected in `docs/references/claude-verified-facts.md`.

## Where Claude Code runs

| Surface | Notes |
|---|---|
| Terminal CLI (`claude`) | The reference experience; everything in this book applies |
| VS Code / JetBrains extensions | Same engine and the same settings files, with an IDE UI and diffs |
| Claude desktop app ("Code") | Sessions against local folders, side-by-side views, worktrees |
| Web / cloud sessions | Runs on Anthropic-hosted machines against a fresh clone of your repo |

## Install and authenticate

Follow the install instructions at https://code.claude.com/docs (native installer recommended). Then:

```bash
claude --version
claude auth login          # sign in with your Claude subscription or Console account
claude auth status         # JSON status; exit code 0 when logged in
claude doctor              # read-only diagnostics of installation and settings
claude update              # update to the latest version
```

API-billed usage can also use `ANTHROPIC_API_KEY`. For CI, `claude setup-token` creates a long-lived OAuth token.

## Mental model

```mermaid
flowchart LR
  U[You: goal + constraints] --> CC[Claude Code agent loop]
  CC --> R[Read / Grep / Glob<br/>understand the code]
  CC --> P[Plan]
  CC --> E[Edit / Write]
  CC --> B[Bash: build, test, git]
  B --> CC
  E --> CC
  CC --> PERM{Permission<br/>rules & hooks}
  PERM -->|allow| CC
  PERM -->|ask| U
  M[CLAUDE.md memory<br/>settings · skills · MCP] --> CC
```

Claude Code's results depend on three things you control:

1. **Context:** what it knows about your project (CLAUDE.md, rules, the files it reads).
2. **Verification:** whether it can check its own work (tests, type checks, linters, a running app).
3. **Guardrails:** what it is allowed to do without asking (permissions, hooks, sandboxing).

# The Interactive Workflow

## Starting sessions

| Command | Purpose |
|---|---|
| `claude` | Start an interactive session in the current directory |
| `claude "explain this project"` | Start with an initial prompt |
| `claude -c` | Continue the most recent conversation in this directory |
| `claude -r "auth-refactor"` | Resume a session by ID or name (`-n` names a session) |
| `claude --model opus` / `--effort high` | Choose the model alias and effort for the session |
| `claude --permission-mode plan` | Start in plan mode (read-only exploration and planning) |
| `claude -w feature-auth` | Start in an isolated git worktree (parallel work, chapter "Parallel Development") |

## Essential slash commands

| Command | Use |
|---|---|
| `/init` | Generate a starter `CLAUDE.md` from the codebase |
| `/memory` | Edit memory files; toggle auto memory |
| `/model`, `/effort`, `/fast` | Switch model, effort level, fast mode |
| `/clear` | Fresh context (start every unrelated task with it) |
| `/compact [focus]` | Summarise the conversation to free context |
| `/context` | Visualise what fills the context window |
| `/usage` (alias `/cost`) | Token usage and cost |
| `/permissions` | Manage allow/ask/deny rules |
| `/hooks`, `/mcp`, `/plugin` | Inspect hooks, MCP servers, plugins |
| `/resume`, `/rewind`, `/branch` | Resume, roll back conversation and/or code, branch a conversation |
| `/plan` | Enter plan mode |
| `/review` / `/code-review` | Review the current diff or a PR |
| `/agents`, `/add-dir`, `/diff`, `/export`, `/doctor`, `/status` | Subagents, extra directories, diff view, export, diagnostics, status |

Type `/` to see everything available, including your own skills and plugin commands.

## Useful interaction techniques

- **Reference files with `@`:** `@src/pricing.ts explain the rounding` pulls the file into context.
- **Interrupt** with Esc when Claude heads the wrong way, and redirect. Earlier is cheaper.
- **Plan mode** (cycle modes with Shift+Tab, or `/plan`): Claude explores and proposes without editing. Approve the
  plan, then let it implement.
- **`ultrathink`** in a prompt raises the effort for that turn on hard problems.
- **Checkpoints:** `/rewind` restores earlier conversation and code states when an approach fails.
- **Side questions:** `/btw` asks a quick question without derailing the main task.

## Permission modes

| Mode | Behaviour |
|---|---|
| `default` | Ask according to rules |
| `acceptEdits` | Auto-accept file edits; still ask for other actions per rules |
| `plan` | Read-only planning |
| `auto` | A classifier approves or denies tool calls; prompts drop sharply |
| `dontAsk` | Deny anything not explicitly allowed |
| `bypassPermissions` | No prompts. Only in isolated sandboxes/containers, never on your workstation with real credentials |

# Memory: CLAUDE.md and Rules

Each session starts with an empty context. **Memory files** carry knowledge across sessions.

## Where memory lives

| Scope | Location | Shared? |
|---|---|---|
| Organisation (managed) | Windows `C:\Program Files\ClaudeCode\CLAUDE.md`; macOS `/Library/Application Support/ClaudeCode/CLAUDE.md`; Linux `/etc/claude-code/CLAUDE.md` | Deployed by IT |
| User | `~/.claude/CLAUDE.md` | Just you, all projects |
| Project | `./CLAUDE.md` or `./.claude/CLAUDE.md` | Committed, whole team |
| Project personal | `./CLAUDE.local.md` | Just you (gitignore it) |
| Path-scoped rules | `.claude/rules/*.md` with `paths:` frontmatter | Committed |
| Auto memory | Claude-written `MEMORY.md` per repository | Just you |

Nested `CLAUDE.md` files in subdirectories load when Claude works there. If a repository has an `AGENTS.md` and no
`CLAUDE.md`, Claude Code reads `AGENTS.md`. To share one file across tools, put `@AGENTS.md` in `CLAUDE.md`.

## What to put in CLAUDE.md

Aim for **under 200 lines**. Include what Claude can't infer quickly and what it gets wrong without being told:

```markdown
# Orders Service
## Commands
- `npm test` — Vitest (must pass before any commit)
- `npm run typecheck` — strict TypeScript
## Architecture
- `src/money.ts` — integer-cent helpers. **Never use floating point for money.**
- `src/pricing.ts` — subtotal → discount → tax → shipping.
## Conventions
- No `any` (use `unknown` + narrowing). ESM imports with `.js` extensions.
## Workflow
- Write a failing test before fixing a bug. Run tests + typecheck after changes.
@.claude/rules/testing.md
```

Avoid: long prose, information already obvious from the code, stale instructions, and contradictions (Claude may
follow either). Review CLAUDE.md like code. When Claude repeatedly makes the same mistake, add one precise line.

## Imports and path-scoped rules

- `@path/to/file.md` imports another file into memory (resolved relative to the importing file).
- `.claude/rules/*.md` files keep CLAUDE.md small. Frontmatter `paths:` globs make a rule load only for matching files:

```markdown
---
paths:
  - "src/api/**/*.ts"
---
# API rules
- Validate request bodies with Zod at the controller boundary.
```

## Auto memory

With auto memory on, Claude keeps notes of your corrections and preferences in a per-repository `MEMORY.md`. The
first 200 lines (or 25 KB) load each session. Toggle it with `/memory`.

# Settings and Permissions

## Settings files and precedence

Highest wins:

1. **Managed** settings (organisation policy)
2. **Command line** (`--settings '<json-or-path>'`, one session)
3. `.claude/settings.local.json` (personal, this project; keep it out of git)
4. `.claude/settings.json` (team, committed)
5. `~/.claude/settings.json` (personal, all projects)

List-valued keys such as `permissions.allow` **merge** across files. Settings files are strict JSON: comments and
trailing commas are errors. Use the schema for editor autocomplete:
`"$schema": "https://json.schemastore.org/claude-code-settings.json"`. Run `/status` to see which sources loaded.

## Permission rules

```json
{
  "permissions": {
    "allow": ["Bash(npm test)", "Bash(npm run test *)", "Bash(git diff *)", "Read"],
    "ask":   ["Bash(git push *)", "Bash(npm install *)"],
    "deny":  ["Read(./.env)", "Read(./.env.*)", "Edit(./migrations/**)", "Bash(rm -rf *)"]
  }
}
```

- Syntax: `Tool` or `Tool(specifier)`. Bash specifiers match command patterns (`*` wildcard). Read/Edit specifiers
  are path globs. MCP tools are named `mcp__<server>__<tool>`.
- `deny` beats `ask` beats `allow`.
- Project `allow` rules apply only after you trust the folder; `deny` and `ask` apply immediately.
- Bash rules match commands *as written*. They are not a sandbox. For stronger isolation use the sandbox (`/sandbox`),
  containers and hooks.

## Other useful settings

| Key | Purpose |
|---|---|
| `model`, `effortLevel` | Default model and effort |
| `env` | Environment variables for sessions |
| `hooks` | Hook configuration (chapter "Hooks Overview") |
| `enabledPlugins` | Plugins on/off |
| `statusLine`, `outputStyle` | Terminal UI customisation |

The full key list is at https://code.claude.com/docs/en/settings.
