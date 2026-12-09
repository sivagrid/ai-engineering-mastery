# Claude Platform & Claude Code — Verified Facts

> **Last verified:** 2026-12-06 against official Anthropic documentation.
> Claude Code version range referenced in the docs at verification time: **v2.1.x** (features cite versions up to v2.1.333).
> This file is the single source of truth for Claude-specific facts used in the books (03, 04, 10) and in `claude-toolkit/`.
> Re-verify before relying on anything marked *version-specific*. Things change fast.

## Sources

| Topic | URL |
|---|---|
| Docs index (machine-readable) | https://code.claude.com/docs/llms.txt |
| CLI reference | https://code.claude.com/docs/en/cli-reference |
| Commands (slash commands) | https://code.claude.com/docs/en/commands |
| Hooks | https://code.claude.com/docs/en/hooks |
| Skills | https://code.claude.com/docs/en/skills |
| Subagents | https://code.claude.com/docs/en/sub-agents |
| Plugins manifest reference | https://code.claude.com/docs/en/plugins-reference |
| MCP in Claude Code | https://code.claude.com/docs/en/mcp |
| Memory / CLAUDE.md | https://code.claude.com/docs/en/memory |
| Settings | https://code.claude.com/docs/en/settings |
| Model configuration | https://code.claude.com/docs/en/model-config |
| Claude API models overview | https://platform.claude.com/docs/en/about-claude/models/overview |
| Pricing | https://platform.claude.com/docs/en/about-claude/pricing |
| Messages API | https://platform.claude.com/docs/en/api/messages/create |
| Tool use | https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview |
| Prompt caching | https://platform.claude.com/docs/en/build-with-claude/prompt-caching |
| Structured outputs | https://platform.claude.com/docs/en/build-with-claude/structured-outputs |
| Agent Skills (API) | https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview |
| Model Context Protocol spec | https://modelcontextprotocol.io |
| TypeScript SDK | https://github.com/anthropics/anthropic-sdk-typescript |
| MCP TypeScript SDK | https://github.com/modelcontextprotocol/typescript-sdk |

## 1. Claude API models (cached table, 2026-11)

| Model | API ID | Context | Input $/MTok | Output $/MTok |
|---|---|---|---|---|
| Claude Fable 5.2 | `claude-fable-5-2` | 1M | 8.00 | 40.00 |
| Claude Opus 5.5 | `claude-opus-5-5` | 1M | 4.00 | 20.00 |
| Claude Sonnet 5.5 | `claude-sonnet-5-5` | 1M | 2.00 | 10.00 |
| Claude Haiku 5.5 | `claude-haiku-5-5` | 1M | 0.10 (≤100K prompt) | 0.50 |
| Claude Haiku 4.5 | `claude-haiku-4-5` | 200K | 1.00 | 5.00 |

Rules that bite (verified):

- Use model IDs exactly as listed; **no date suffix**.
- **Thinking:** current models use `thinking: { type: "adaptive" }` (or omit it). `budget_tokens` is rejected (HTTP 400) on Opus 5.5 / Sonnet 5.5 / Fable 5.x. On Opus 5.5 thinking **cannot be disabled**; control cost/depth with `output_config: { effort: "low" | "medium" | "high" | "xhigh" | "max" }`. Opus 5.5 default effort is `medium`.
- **Sampling params** (`temperature`, `top_p`, `top_k`) are rejected on current models.
- **Assistant prefill is removed** on current models — use structured outputs (`output_config.format`) or instructions.
- **Forced tool choice** (`tool_choice: {type:"any"|"tool"}`) returns 400 on Opus 5.5 / Sonnet 5.5 / Fable 5.1+. Use `auto` + `strict: true` + an instruction.
- Structured outputs: `output_config: { format: {...} }` (old `output_format` is deprecated).
- Always check `stop_reason` (`end_turn`, `max_tokens`, `stop_sequence`, `tool_use`, `pause_turn`, `refusal`).
- Prompt caching is a **prefix match** (order: `tools` → `system` → `messages`); verify with `usage.cache_read_input_tokens`.
- Token counting: `client.messages.countTokens(...)`.
- TypeScript SDK: `@anthropic-ai/sdk` (v1.17.0 at verification). `new Anthropic()` reads `ANTHROPIC_API_KEY`. Typed errors: `Anthropic.RateLimitError`, `Anthropic.AuthenticationError`, `Anthropic.APIError`...
- Tool Runner (beta): `client.beta.messages.toolRunner({...tools: [betaZodTool(...)]})` from `@anthropic-ai/sdk/helpers/beta/zod`.
- MCP connector (API side): needs both `mcp_servers: [{type:"url", url, name}]` **and** `tools: [{type:"mcp_toolset", mcp_server_name}]` with beta `mcp-client-2025-11-20`.

## 2. Claude Code model aliases (version-specific)

| Alias | Resolves to (Anthropic API) |
|---|---|
| `default` | Opus 5.5 for most plans/API |
| `opus` / `best` | Opus 5.5 |
| `sonnet` | Sonnet 5.5 |
| `haiku` | Haiku 5.5 |
| `fable` | Fable 5.2 (never the default; select explicitly) |
| `opusplan` | Opus in plan mode, Sonnet for execution |

Model selection priority: `/model` → `--model` → `ANTHROPIC_MODEL` → `model` in settings → `ANTHROPIC_DEFAULT_MODEL`.
Effort: `/effort <level>`, `--effort <level>`, `CLAUDE_CODE_EFFORT_LEVEL`, `effortLevel` setting (low|medium|high|xhigh). Prompt keyword `ultrathink` raises effort for one turn.
Pin aliases: `ANTHROPIC_DEFAULT_OPUS_MODEL`, `ANTHROPIC_DEFAULT_SONNET_MODEL`, `ANTHROPIC_DEFAULT_HAIKU_MODEL`, `ANTHROPIC_DEFAULT_FABLE_MODEL`.

## 3. CLI essentials

| Command | Purpose |
|---|---|
| `claude` | Interactive session |
| `claude "query"` | Interactive session with initial prompt |
| `claude -p "query"` | Non-interactive (print) mode, then exit |
| `cat file \| claude -p "query"` | Pipe content |
| `claude -c` / `claude -c -p "..."` | Continue most recent conversation in this directory |
| `claude -r "<id-or-name>" "query"` | Resume a session |
| `claude update` / `claude install [version\|stable\|latest]` | Update / install binary |
| `claude auth login\|logout\|status` | Authentication |
| `claude mcp ...` | Manage MCP servers |
| `claude plugin ...` (alias `plugins`) | Manage plugins; `claude plugin validate ./dir` |
| `claude doctor` | Read-only diagnostics |
| `claude agents` | Agent view for background sessions |
| `claude setup-token` | Long-lived OAuth token for CI |

Key flags: `--model`, `--effort`, `--permission-mode` (`default`, `acceptEdits`, `plan`, `auto`, `dontAsk`, `bypassPermissions`), `--allowedTools` / `--disallowedTools` (permission rules), `--tools` (restrict built-in set), `--add-dir`, `--agents '<json>'`, `--agent`, `--mcp-config`, `--strict-mcp-config`, `--append-system-prompt[-file]`, `--system-prompt[-file]`, `--output-format text|json|stream-json`, `--input-format text|stream-json`, `--json-schema`, `--max-turns`, `--max-budget-usd` (print mode), `--worktree/-w <name>`, `--name/-n`, `--resume/-r`, `--continue/-c`, `--fork-session`, `--settings`, `--setting-sources`, `--plugin-dir`, `--debug`, `--verbose`, `--bare`, `--safe-mode`, `--dangerously-skip-permissions` (avoid).

## 4. Slash commands (selection)

`/init` (create CLAUDE.md), `/memory`, `/model`, `/effort`, `/fast`, `/clear`, `/compact [instructions]`, `/context`, `/usage` (`/cost` alias), `/config`, `/permissions`, `/hooks`, `/mcp`, `/plugin`, `/reload-plugins`, `/reload-skills`, `/agents`, `/list-agents`, `/add-dir`, `/cd`, `/resume`, `/rewind`, `/branch`, `/fork`, `/export`, `/diff`, `/review` & `/code-review [level]`, `/plan`, `/goal`, `/loop`, `/batch`, `/btw`, `/doctor`, `/status`, `/help`, `/output-style`, `/sandbox`, `/rename`, `/install-github-app`.

## 5. Memory (CLAUDE.md)

| Scope | Location |
|---|---|
| Managed policy | Windows `C:\Program Files\ClaudeCode\CLAUDE.md`; macOS `/Library/Application Support/ClaudeCode/CLAUDE.md`; Linux `/etc/claude-code/CLAUDE.md` |
| User | `~/.claude/CLAUDE.md` |
| Project (shared) | `./CLAUDE.md` or `./.claude/CLAUDE.md` |
| Project (personal) | `./CLAUDE.local.md` |
| Path-scoped rules | `.claude/rules/*.md` (with `paths:` frontmatter globs) |
| Auto memory | Claude-written `MEMORY.md` per repo; first 200 lines / 25KB loaded |

- Imports: `@path/to/file.md` inside CLAUDE.md.
- `AGENTS.md` is read when no CLAUDE.md exists (configurable).
- Guidance: target **< 200 lines** per CLAUDE.md; remove contradictions.

## 6. Settings

Precedence (highest first): managed → `--settings` (command line) → `.claude/settings.local.json` → `.claude/settings.json` → `~/.claude/settings.json`. List keys (e.g. `permissions.allow`) **merge** across files.

```json
{
  "$schema": "https://json.schemastore.org/claude-code-settings.json",
  "permissions": {
    "allow": ["Bash(npm run lint)", "Bash(npm run test *)"],
    "deny": ["Read(./.env)", "Read(./.env.*)"]
  }
}
```

Settings files are strict JSON (no comments, no trailing commas). `permissions.defaultMode` values `auto`/`bypassPermissions` do not take effect from project/local files.

## 7. Skills

Locations: `~/.claude/skills/<name>/SKILL.md` (personal), `.claude/skills/<name>/SKILL.md` (project), `<plugin>/skills/<name>/SKILL.md` (plugin, invoked `/plugin:skill`). Collision priority: enterprise > personal > project.

Frontmatter (all optional; `description` strongly recommended): `name`, `description`, `when_to_use`, `argument-hint`, `arguments`, `disable-model-invocation`, `user-invocable`, `allowed-tools`, `disallowed-tools`, `model`, `effort`, `context: fork`, `agent`, `background`, `hooks`, `paths`, `shell`.

Substitutions: `$ARGUMENTS`, `$ARGUMENTS[N]` / `$N`, `$name`, `${CLAUDE_SESSION_ID}`, `${CLAUDE_SKILL_DIR}`, `${CLAUDE_PROJECT_DIR}`. Dynamic context injection: a line `` !`git diff HEAD` `` runs the command and inlines its output.

`.claude/commands/<name>.md` (older format) still works; skills and commands are merged; a skill wins on name collision. Keep `SKILL.md` under ~500 lines and put detail in supporting files.

## 8. Subagents

Locations/priority: managed > `--agents` CLI JSON > `.claude/agents/` > `~/.claude/agents/` > plugin `agents/`.
Required frontmatter: `name`, `description`. Optional: `tools`, `disallowedTools`, `model` (`sonnet|opus|haiku|fable|<id>|inherit`), `permissionMode`, `maxTurns`, `skills`, `mcpServers`, `hooks`, `memory` (`user|project|local`), `background`, `effort`, `isolation: worktree`, `color`, `initialPrompt`.
Built-ins: `Explore` (read-only search), `Plan` (read-only), `general-purpose`, `claude`, `statusline-setup`, `claude-code-guide`, `web-fetch`.

## 9. Hooks

Configured under `"hooks"` in any settings file, plugin `hooks/hooks.json`, or skill/subagent frontmatter.

```json
{
  "hooks": {
    "PreToolUse": [
      { "matcher": "Bash", "hooks": [ { "type": "command", "command": "node .claude/hooks/guard.mjs", "timeout": 30 } ] }
    ]
  }
}
```

- Handler types: `command`, `http`, `mcp_tool`, `prompt`, `agent` (experimental).
- Matcher: `"*"`/empty = all; `Edit|Write` exact alternatives; other characters → JS regex.
- Main events: `SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PermissionRequest`, `PostToolUse`, `PostToolUseFailure`, `Notification`, `SubagentStart`, `SubagentStop`, `Stop`, `PreCompact`, `PostCompact`, `InstructionsLoaded`, `ConfigChange`, `SessionEnd` (+ more, see docs).
- Stdin JSON: `session_id`, `transcript_path`, `cwd`, `permission_mode`, `hook_event_name`; tool events add `tool_name`, `tool_input`, `tool_use_id`.
- Exit codes: `0` success (stdout JSON parsed if it is one object; for `UserPromptSubmit`/`SessionStart` plain stdout becomes context); `2` = block (stderr is the reason) on blocking events; other = non-blocking error.
- JSON output: `continue`, `stopReason`, `systemMessage`, `decision: "block"` + `reason`, `hookSpecificOutput: { hookEventName, permissionDecision: allow|deny|ask|defer, permissionDecisionReason, additionalContext }`.

## 10. MCP in Claude Code

```bash
claude mcp add --transport http <name> <url> [--header "Authorization: Bearer ..."]
claude mcp add [--env KEY=value] [--scope local|project|user] <name> -- <command> [args...]
claude mcp list | get <name> | remove <name> | add-json <name> '<json>'
```

Scopes: `local` (default, `~/.claude.json`, this project), `project` (`.mcp.json`, committed), `user` (`~/.claude.json`, all projects). SSE transport is deprecated in favour of HTTP.

```json
{
  "mcpServers": {
    "kb": { "command": "node", "args": ["dist/server.js"], "env": { "KB_DIR": "${KB_DIR:-./data}" } },
    "remote": { "type": "http", "url": "${API_BASE_URL:-https://api.example.com}/mcp", "headers": { "Authorization": "Bearer ${API_KEY}" } }
  }
}
```

Env-var expansion `${VAR}` and `${VAR:-default}` works in `command`, `args`, `env`, `url`, `headers`. Timeouts: `MCP_TIMEOUT`, `MCP_TOOL_TIMEOUT`.

## 11. Plugins

Layout: `.claude-plugin/plugin.json` (optional manifest; only `name` required), `skills/`, `commands/`, `agents/`, `hooks/hooks.json`, `.mcp.json`, `.lsp.json`, `output-styles/`, `bin/`. All manifest paths must start with `./`. Components are namespaced (`plugin-name:component`). `${CLAUDE_PLUGIN_ROOT}` (install dir) and `${CLAUDE_PLUGIN_DATA}` (persistent data) are available. Validate with `claude plugin validate ./my-plugin [--strict]`; load locally with `claude --plugin-dir ./my-plugin`. Names starting with `claude-`/`anthropic-` are reserved.

## 12. Claude Desktop (MCP for the chat app)

Claude Desktop reads local MCP servers from `claude_desktop_config.json`:
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`
- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`

Shape: `{ "mcpServers": { "<name>": { "command": "...", "args": [...], "env": {...} } } }`. Restart the app after editing. (Source: https://modelcontextprotocol.io/quickstart/user — re-verify; Desktop also supports one-click `.mcpb` extensions.)

## Cloud platforms and data residency (added 2026-12-09)

> Verified 2026-12-09 against Anthropic's platform-availability reference and these pages:
> [Claude in Amazon Bedrock](https://platform.claude.com/docs/en/build-with-claude/claude-in-amazon-bedrock),
> [Claude Platform on AWS](https://platform.claude.com/docs/en/build-with-claude/claude-platform-on-aws),
> [Claude Models on Google Cloud (Anthropic managed)](https://platform.claude.com/docs/en/build-with-claude/claude-models-on-google-cloud/anthropic-managed).
> Feature availability changes often: re-check before promising a feature to a customer.

| Platform | Operated by | TypeScript client | Model IDs |
|---|---|---|---|
| Claude API (first party) | Anthropic | `@anthropic-ai/sdk` → `new Anthropic()` | `claude-opus-5-5` |
| Claude Platform on AWS | Anthropic (same-day API parity), AWS IAM + billing | `@anthropic-ai/aws-sdk` → `new AnthropicAws()`; needs `AWS_REGION` + `ANTHROPIC_AWS_WORKSPACE_ID` | bare: `claude-opus-5-5` |
| Claude in Amazon Bedrock | AWS (feature subset) | `@anthropic-ai/bedrock-sdk` (Mantle client) | `anthropic.` prefix: `anthropic.claude-opus-5-5` |
| Claude Models on Google Cloud (Anthropic managed) | Anthropic, Google IAM + billing | `@anthropic-ai/google-cloud-sdk` → `new AnthropicGoogleCloud()` (beta) | bare |
| Google Vertex AI ("Google managed") | Google (feature subset) | `AnthropicVertex` client | per Vertex docs |
| Microsoft Foundry | Microsoft / Anthropic-hosted deployments | per Foundry docs | per deployment |

Feature availability (Yes / No; beta shown as beta):

| Feature | 1P | Platform on AWS | Bedrock | Vertex | Foundry |
|---|---|---|---|---|---|
| Messages, streaming, tool use, PDF input, structured outputs, prompt caching, token counting, citations | Yes | Yes | Yes | Yes | Yes |
| `inference_geo` data residency | Yes | Yes | No | No | No |
| Message Batches | Yes | Yes | No | No | No |
| Files API | Yes | Yes | No | No | Yes (Anthropic-hosted deployments) |
| Web search (server tool) | Yes | Yes | No | Yes (basic version) | Yes |
| Web fetch / code execution (server tools) | Yes | Yes | No | No | Yes |
| Agent Skills (Messages API) | Yes | Yes | No | No | Yes |
| MCP connector | beta | beta | No | No | beta |
| Managed Agents | beta | beta | No | No | No |
| Models API | Yes | Yes | No | No | No |

Notes: on Claude Models on Google Cloud (Anthropic managed), `inference_geo` defaults to `"global"`; `"us"` gives US-only inference
at 1.1x price. Server-side `fallbacks` are unavailable on Bedrock, Vertex and Foundry (use the SDK's client-side
refusal-fallback middleware there).
