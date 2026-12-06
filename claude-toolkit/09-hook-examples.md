# Hook Examples

> Protocol verified 2026-12-06 (https://code.claude.com/docs/en/hooks). All scripts are Node (cross-platform) in
> `kit/.claude/hooks/`, wired up in `kit/.claude/settings.json`. Project 04 contains unit tests for most of them.

| Script | Event / matcher | Behaviour |
|---|---|---|
| `session-context.mjs` | SessionStart | Prints git branch, dirty files and recent commits (stdout → context) |
| `guard-bash.mjs` | PreToolUse `Bash` | Denies `rm -rf /`, force pushes, `git reset --hard`, curl-pipe-shell, `cat .env`, destructive SQL, `npm publish` |
| `protect-files.mjs` | PreToolUse `Edit\|Write` | Denies edits to `.env*`, `migrations/`, lockfiles, `.claude/settings.json` |
| `no-secrets.mjs` | PreToolUse `Edit\|Write` | Denies writes containing key-like strings |
| `format-on-edit.mjs` | PostToolUse `Edit\|Write` | Runs Prettier on the edited file if the project has it |
| `post-edit-quality.mjs` | PostToolUse `Edit\|Write` | Feedback (`decision: "block"`) on `any`, `console.log`, `.only` |
| `audit-log.mjs` | PostToolUse `*` | Appends redacted tool calls to `.claude/logs/tool-audit.jsonl` |
| `stop-tests-gate.mjs` | Stop | Blocks finishing while tests fail; gives up after 3 blocks (loop guard) |

## Protocol cheat sheet

- Input: JSON on stdin (`session_id`, `cwd`, `hook_event_name`, `tool_name`, `tool_input`, …).
- Exit `0`: success (stdout parsed if it's one JSON object). Exit `2`: block (stderr is the reason). Other: non-blocking error.
- PreToolUse decision: `{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"..."}}`.
- PostToolUse / Stop feedback: `{"decision":"block","reason":"..."}`.
- Use `"command": "node \"${CLAUDE_PROJECT_DIR}/.claude/hooks/x.mjs\""` so hooks work from subdirectories.

## Test a hook by hand

```bash
echo '{"tool_name":"Bash","tool_input":{"command":"git push --force origin main"}}' | node .claude/hooks/guard-bash.mjs
```

PowerShell:

```powershell
'{"tool_name":"Bash","tool_input":{"command":"git push --force origin main"}}' | node .claude/hooks/guard-bash.mjs
```

## Notification hook (desktop toast, macOS example)

```json
{ "hooks": { "Notification": [ { "hooks": [ { "type": "command", "command": "osascript -e 'display notification \"Claude needs input\" with title \"Claude Code\"'" } ] } ] } }
```

On Windows, use a PowerShell `BurntToast` command or an `http` hook that posts to a chat webhook.
