# Claude Code CLI — Commands Reference

> Verified against https://code.claude.com/docs/en/cli-reference and /commands on **2026-12-06** (Claude Code **v2.1.x**).
> Flags marked *(vX)* were documented as requiring that version or later. Run `claude --help` and `/help` for your installed version.

## Shell commands

| Command | Purpose |
|---|---|
| `claude` | Interactive session in the current directory |
| `claude "explain this project"` | Interactive session with an initial prompt |
| `claude -p "query"` | Print (headless) mode: answer and exit |
| `cat file \| claude -p "query"` | Pipe content into print mode |
| `claude -c` / `claude --continue` | Continue the most recent conversation here |
| `claude -r <id-or-name> ["query"]` | Resume a session (`-n name` names a new one) |
| `claude update` | Update to the latest version |
| `claude install [version\|stable\|latest]` | Install/reinstall the native binary |
| `claude auth login \| logout \| status` | Authentication (`status` exits 0 when logged in) |
| `claude doctor` | Read-only diagnostics, including rejected settings |
| `claude mcp add\|list\|get\|remove\|add-json\|login\|logout` | MCP server management |
| `claude plugin ...` (alias `plugins`) | Plugin management, `claude plugin validate <dir> [--strict]` |
| `claude plugin marketplace add <path-or-repo>` | Register a marketplace |
| `claude plugin install <plugin>@<marketplace>` | Install a plugin |
| `claude agents` | Agent view for background sessions |
| `claude attach <id>`, `claude logs <id>`, `claude stop <id>` | Manage background sessions |
| `claude setup-token` | Long-lived OAuth token for CI |

## Most useful flags

| Flag | Purpose |
|---|---|
| `--model <alias\|id>` | `opus`, `sonnet`, `haiku`, `fable`, `opusplan`, or a full model id |
| `--effort <level>` | `low`, `medium`, `high`, `xhigh`, `max` |
| `--permission-mode <mode>` | `default`, `acceptEdits`, `plan`, `auto`, `dontAsk`, `bypassPermissions` |
| `--allowedTools "Read" "Bash(npm test)"` | Pre-approve tools (permission-rule syntax) |
| `--disallowedTools "Edit" "Bash(rm *)"` | Deny tools or specific calls |
| `--tools "Read,Grep"` | Restrict the built-in tool set |
| `--add-dir <path>` | Additional working directories |
| `--agents '<json>'` / `--agent <name>` | Session-defined subagents / run as an agent |
| `--mcp-config <file>` / `--strict-mcp-config` | Load specific MCP configs / only those |
| `--append-system-prompt[-file]` | Add to the default system prompt |
| `--system-prompt[-file]` | Replace the system prompt (rarely needed) |
| `--output-format text\|json\|stream-json` | Print-mode output format |
| `--input-format text\|stream-json` | Print-mode input format |
| `--json-schema '<schema>'` | Validated JSON output (print mode) |
| `--max-turns N`, `--max-budget-usd N` | Bound print-mode runs |
| `-w, --worktree <name>` | Start in an isolated git worktree |
| `--bg`, `--background` | Start as a background agent |
| `--fork-session` | New session id when resuming |
| `--settings <file-or-json>`, `--setting-sources user,project,local` | Session settings |
| `--plugin-dir <dir>` | Load a local plugin for this session |
| `--debug [categories]`, `--verbose` | Diagnostics |
| `--safe-mode`, `--bare` | Start without customisations / minimal discovery |
| `--dangerously-skip-permissions` | Bypass all prompts. **Only in isolated sandboxes** |

## In-session slash commands (selection)

| Command | Purpose |
|---|---|
| `/init` | Create a starter CLAUDE.md |
| `/memory` | Edit memory files; toggle auto memory |
| `/model`, `/effort`, `/fast` | Model, effort, fast mode |
| `/clear`, `/compact [focus]`, `/context` | Context management |
| `/usage` (alias `/cost`) | Token usage and cost |
| `/permissions`, `/hooks`, `/mcp`, `/plugin`, `/config`, `/status` | Configuration |
| `/reload-skills`, `/reload-plugins` | Pick up edits |
| `/agents`, `/list-agents` | Subagents |
| `/plan`, `/goal`, `/loop`, `/batch` | Planning and orchestration helpers |
| `/review` (alias of `/code-review`) | Review the diff, a branch or a PR |
| `/resume`, `/rewind`, `/branch`, `/fork`, `/rename`, `/export`, `/diff` | Sessions and history |
| `/add-dir`, `/cd` | Directories |
| `/doctor`, `/help`, `/release-notes` | Help and diagnostics |

## Recipes

```bash
# Read-only investigation
claude --permission-mode plan "Why is the nightly job slow? Propose fixes; don't edit."

# CI review, bounded and machine-readable
git diff origin/main...HEAD | claude -p "Review for bugs and security issues. JSON output." \
  --output-format json --max-turns 5 --max-budget-usd 1 --allowedTools "Read" "Grep" "Glob"

# Parallel feature work
claude -w feature-auth
claude -w feature-billing

# Session-only reviewer agents generated from files (project 14)
claude --agents "$(npm run -s agents:json -w 14-claude-subagents)"
```
