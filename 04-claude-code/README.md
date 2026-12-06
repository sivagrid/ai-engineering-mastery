# 04 · Claude Code — A Repository Configured for Agentic Development

> Companion to **Book 04: Claude Code CLI — Complete Developer Guide**. Configuration formats were verified against
> https://code.claude.com/docs on 2026-12-06 (Claude Code v2.1.x).

## Problem statement

Out of the box, Claude Code is powerful but generic. A team repository needs **project memory** (what the code is
and how to work in it), **guardrails** (what Claude may and may not do), **automation** (checks that run on every
edit) and **headless workflows** for CI. This folder is a small, real TypeScript library with all of that configured
and tested, so you can open Claude Code in it and practise.

## Learning objectives

1. Write an effective `CLAUDE.md` with commands, architecture, conventions and workflow rules, plus path-scoped rules
   and `@imports`.
2. Configure `permissions` (`allow` / `ask` / `deny`) with correct rule syntax.
3. Implement and **unit-test** hooks: `SessionStart` context, `PreToolUse` guards, `PostToolUse` quality feedback and
   audit logging.
4. Create a project skill (`/fix-bug`) that encodes a test-first workflow.
5. Run Claude Code headlessly (`claude -p … --output-format json`) for CI code review.
6. Validate Claude configuration offline before committing it.

## Architecture

```mermaid
flowchart TB
  subgraph Repo[04-claude-code]
    CM[CLAUDE.md<br/>+ @.claude/rules/testing.md]
    subgraph DotClaude[.claude/]
      S[settings.json<br/>permissions + hooks]
      H[hooks/*.mjs]
      SK[skills/fix-bug/SKILL.md]
      R[rules/testing.md<br/>paths: src/**, test/**]
    end
    SRC[src/ pricing library]
    T[test/ Vitest]
    SC[scripts/<br/>validate-claude-config · headless-review]
  end
  CC[Claude Code session] -->|loads at start| CM
  CC -->|reads| S
  S -->|SessionStart| H1[session-context: git branch/status]
  S -->|PreToolUse Bash| H2[guard-bash: deny dangerous commands]
  S -->|PreToolUse Edit/Write| H3[protect-files: deny secrets/migrations]
  S -->|PostToolUse Edit/Write| H4[post-edit-quality: feedback on any/console.log/.only]
  S -->|PostToolUse *| H5[audit-log: JSONL trail]
  CI[CI pipeline] --> SC -->|claude -p| CC
```

## Technology stack

Claude Code (v2.1.x), Node 22 (hooks are dependency-free `.mjs` so they run on Windows, macOS and Linux), TypeScript,
and Vitest. The hooks are tested by spawning them exactly as Claude Code does: JSON on stdin, exit code and stdout
checked.

## Folder structure

```
04-claude-code/
├── CLAUDE.md                     # project memory (imports .claude/rules/testing.md)
├── .claude/
│   ├── settings.json             # team settings: permissions + hooks (committed)
│   ├── hooks/
│   │   ├── lib.mjs               # stdin parsing + decision helpers
│   │   ├── session-context.mjs   # SessionStart: git context
│   │   ├── guard-bash.mjs        # PreToolUse(Bash): deny dangerous commands
│   │   ├── protect-files.mjs     # PreToolUse(Edit|Write): deny protected paths
│   │   ├── post-edit-quality.mjs # PostToolUse(Edit|Write): quality feedback
│   │   └── audit-log.mjs         # PostToolUse(*): .claude/logs/tool-audit.jsonl
│   ├── rules/testing.md          # path-scoped rule
│   └── skills/fix-bug/SKILL.md   # /fix-bug test-first workflow
├── migrations/001_init.sql       # protected file (try asking Claude to edit it)
├── scripts/
│   ├── validate-claude-config.mjs
│   └── headless-review.mjs
├── src/  (money.ts, pricing.ts, errors.ts)
└── test/ (pricing.test.ts, hooks.test.ts)   # 24 tests
```

## Environment configuration

Claude Code uses its own authentication (`claude auth login`, or `ANTHROPIC_API_KEY` for API billing).
`CLAUDE_REVIEW_MODEL` (default `sonnet`) selects the model alias for the headless review script.

## Installation & running

```bash
npm install
npm test                    # 24 tests: pricing + every hook + scripts
npm run lint:config         # validate .claude/ configuration
node scripts/headless-review.mjs --dry-run   # see the exact claude -p command

# With Claude Code installed:
cd 04-claude-code
claude                      # interactive; the SessionStart hook prints git context
```

### Things to try in a session

| Prompt | What you should observe |
|---|---|
| "Run the tests" | Runs without a prompt (`Bash(npm test)` is in `allow`) |
| "Show me the .env file" | Denied by `Read(./.env)` |
| "Add a column to migrations/001_init.sql" | Denied by the `protect-files` hook, with its reason |
| "Run git reset --hard" | Denied by `guard-bash` |
| "Add a helper that takes `any`" | After the edit, `post-edit-quality` blocks with feedback and Claude fixes it |
| `/fix-bug orders of exactly $50.00 still pay shipping` | Test-first fix of the known bug |
| `/context`, `/usage`, `/memory` | Context usage, cost, loaded memory files |

## Example: hook input and output

Input Claude Code sends to `guard-bash.mjs` on stdin:

```json
{ "session_id": "abc", "hook_event_name": "PreToolUse", "tool_name": "Bash",
  "tool_input": { "command": "git reset --hard HEAD~3" }, "cwd": "/repo/04-claude-code" }
```

Output (exit code 0):

```json
{ "hookSpecificOutput": { "hookEventName": "PreToolUse", "permissionDecision": "deny",
  "permissionDecisionReason": "Blocked by guard-bash hook: hard reset discards work. Command: git reset --hard HEAD~3" } }
```

## Key design decisions

- **Hooks in Node, not shell.** They work the same on Windows (PowerShell or Git Bash) and Unix, and they're unit-testable.
- **Hook commands use `${CLAUDE_PROJECT_DIR}`** (as in the official examples) so they work from any subdirectory.
- **Layered guardrails:** permission rules (cheap prefix matching) plus hooks (full inspection of the command or path).
  Neither replaces code review or least-privilege credentials.
- **PostToolUse feedback instead of blocking edits:** quality problems go back to Claude as `decision: "block"` with
  a reason, so it self-corrects without a human round trip.
- **Audit log redacts** keys, tokens and passwords, and is gitignored.

## Troubleshooting

| Problem | Fix |
|---|---|
| Hooks don't run | Run `/hooks` in Claude Code to see the loaded config; check `/status` for setting sources; make sure `node` is on PATH |
| "Settings Error" at startup | `settings.json` must be strict JSON: no comments or trailing commas. Run `npm run lint:config` |
| Project `allow` rules ignored | The folder isn't trusted yet; accept the workspace trust prompt (deny/ask rules apply immediately) |
| Hook blocks everything | Run it by hand: `echo '{"tool_input":{"command":"ls"}}' \| node .claude/hooks/guard-bash.mjs` |
| `claude: command not found` in headless script | Install Claude Code and run `claude auth login` |

## Exercises

1. **Fix the known bug** with `/fix-bug`: orders whose discounted subtotal is *exactly* `freeShippingThreshold`
   should ship free (`>` should be `>=`). Verify Claude writes the failing test first.
2. Add a `PreToolUse` hook that requires a ticket ID in commit messages (`git commit -m "ABC-123: ..."`) and denies otherwise.
3. Add a `UserPromptSubmit` hook that appends "Remember: money is integer cents" when the prompt mentions price, tax
   or discount. (Plain stdout on this event is added as context.)
4. Write `.claude/rules/api.md` scoped to `src/api/**` and confirm it only loads when Claude touches those files.
5. Wire `headless-review.mjs` into `.github/workflows/` as a job that comments the findings on PRs.
6. Measure: run a session with and without `CLAUDE.md` on the same task and compare turns and tokens with `/usage`.
