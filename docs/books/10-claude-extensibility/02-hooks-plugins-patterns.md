# Hooks

Hooks run **your code** at defined points in Claude Code's lifecycle. Instructions can be ignored; hooks can't. That
makes them the tool for guarantees.

## Configuration

Hooks live under `"hooks"` in any settings file (`~/.claude/settings.json`, `.claude/settings.json`,
`.claude/settings.local.json`, managed), in a plugin's `hooks/hooks.json`, or in skill/subagent frontmatter.

```json
{
  "hooks": {
    "PreToolUse": [
      { "matcher": "Bash", "hooks": [{ "type": "command", "command": "node \"${CLAUDE_PROJECT_DIR}/.claude/hooks/guard-bash.mjs\"", "timeout": 10 }] },
      { "matcher": "Edit|Write", "hooks": [{ "type": "command", "command": "node \"${CLAUDE_PROJECT_DIR}/.claude/hooks/protect-files.mjs\"" }] }
    ],
    "PostToolUse": [
      { "matcher": "Edit|Write", "hooks": [{ "type": "command", "command": "node \"${CLAUDE_PROJECT_DIR}/.claude/hooks/post-edit-quality.mjs\"" }] }
    ],
    "SessionStart": [
      { "hooks": [{ "type": "command", "command": "node \"${CLAUDE_PROJECT_DIR}/.claude/hooks/session-context.mjs\"" }] }
    ]
  }
}
```

- **Matcher:** `"*"`, `""` or omitted matches all. Plain names and `|` lists match exactly (`Edit|Write`). Other
  characters make it a JavaScript regex (`mcp__memory__.*`).
- **Handler types:** `command` (shell command), `http` (POST JSON to a URL), `mcp_tool` (call an MCP tool), `prompt`
  (single-turn model evaluation), `agent` (subagent with tools, experimental).
- **Common fields:** `timeout` (seconds), `if` (permission-rule syntax filter for tool events), `statusMessage`.

## Events (selection)

| Event | Fires | Can block? |
|---|---|---|
| `SessionStart` | Session begins or resumes | No (stdout becomes context) |
| `UserPromptSubmit` | Before a prompt is processed | Yes |
| `PreToolUse` | Before a tool call | Yes (allow/deny/ask/defer) |
| `PermissionRequest` | A tool call needs a permission decision | Via decision object |
| `PostToolUse` / `PostToolUseFailure` | After a tool call | Feedback only |
| `SubagentStart` / `SubagentStop` | Subagent lifecycle | Stop: yes |
| `Stop` | Claude finishes responding | Yes (continues the conversation) |
| `PreCompact` / `PostCompact` | Around compaction | Pre: yes |
| `InstructionsLoaded` | CLAUDE.md or rules loaded | No |
| `ConfigChange` | A settings file changed mid-session | Yes |
| `Notification`, `SessionEnd` | Notifications, termination | No |

## Protocol

Input is one JSON object on stdin: `session_id`, `transcript_path`, `cwd`, `permission_mode`, `hook_event_name`, and
for tool events `tool_name`, `tool_input` and `tool_use_id`.

| Exit code | Meaning |
|---|---|
| `0` | Success. stdout is parsed as JSON if it is a single object. On `SessionStart`/`UserPromptSubmit`, plain stdout is added as context |
| `2` | Blocking error on events that can block. stderr is the reason Claude sees |
| other | Non-blocking error; the action proceeds |

JSON output fields include `continue` / `stopReason`, `systemMessage`, top-level `decision: "block"` + `reason`
(e.g. PostToolUse, Stop), and `hookSpecificOutput` with `hookEventName` plus event-specific fields such as
`permissionDecision` (`allow | deny | ask | defer`), `permissionDecisionReason` and `additionalContext`.

```js
// PreToolUse(Bash): deny dangerous commands (project 04)
const input = JSON.parse(fs.readFileSync(0, "utf8"));
const why = evaluate(input.tool_input?.command ?? "");
if (why) {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: `Blocked: ${why}` } }));
}
process.exit(0);
```

## Patterns

| Pattern | Event | Example |
|---|---|---|
| Guardrail | PreToolUse | Deny `rm -rf`, force pushes, edits to migrations or `.env` |
| Secret scanning | PreToolUse (Write/Edit) | Block content matching key patterns (project 13's plugin hook) |
| Auto-format / lint feedback | PostToolUse | Run a formatter; return problems with `decision: "block"` so Claude fixes them |
| Context injection | SessionStart / UserPromptSubmit | Git status, ticket details, today's on-call |
| Completion gates | Stop | Block stopping until tests pass (guard against loops) |
| Audit trail | PostToolUse `*` | Append redacted tool calls to JSONL |
| Notifications | Notification / Stop | Desktop or chat notification when Claude needs input |

## Writing reliable hooks

- Write them in Node (or another cross-platform runtime) and **unit-test** them by piping JSON to stdin (project 04).
- Fail open on hook bugs (non-blocking error) unless the hook is a security control.
- Keep them fast; set `timeout`.
- Normalise Windows paths (`\` → `/`) before matching.
- Never log secrets or full file contents.
- Review hook changes like production code: they run with your permissions on every matching event.

# Plugins and Marketplaces

A plugin bundles skills, commands, agents, hooks, MCP servers, LSP servers and output styles into one installable unit.

## Layout

```
eng-standards/
├── .claude-plugin/plugin.json     # optional manifest; only "name" is required
├── skills/<name>/SKILL.md
├── commands/*.md                  # legacy commands (prefer skills)
├── agents/*.md
├── hooks/hooks.json               # { "hooks": { ...event map... } }  (wrapper required)
├── .mcp.json                      # MCP servers
├── scripts/                       # referenced via ${CLAUDE_PLUGIN_ROOT}
└── bin/                           # executables added to the Bash tool's PATH while enabled
```

```json
{
  "$schema": "https://json.schemastore.org/claude-code-plugin-manifest.json",
  "name": "eng-standards",
  "displayName": "Engineering Standards",
  "version": "1.0.0",
  "description": "Team engineering standards: skills, a reviewer agent and a guard hook",
  "author": { "name": "Platform Team" },
  "license": "MIT"
}
```

Rules (verified): manifest component paths must start with `./` and stay inside the plugin; names starting with
`claude-`, `anthropic-` and similar are reserved; components are namespaced (`eng-standards:standards-reviewer`,
`/eng-standards:test-plan`); a `CLAUDE.md` at the plugin root is **not** loaded; `${CLAUDE_PLUGIN_ROOT}` (install
directory) and `${CLAUDE_PLUGIN_DATA}` (persistent data) are available to hooks, MCP servers and content; `userConfig`
prompts users for settings, with `sensitive` values stored securely.

## Marketplaces

A marketplace is a repository or directory with `.claude-plugin/marketplace.json`:

```json
{
  "name": "ai-engineering-mastery-local",
  "owner": { "name": "AI Engineering Mastery" },
  "description": "Local marketplace for course plugins",
  "plugins": [{ "name": "eng-standards", "source": "./plugins/eng-standards", "description": "..." }]
}
```

`name`, `owner` and `plugins` are required, and each entry needs `name` and `source` (a relative path or an object
such as `{ "source": "github", "repo": "org/repo" }`).

```bash
claude plugin validate ./plugins/eng-standards --strict
claude plugin marketplace add ./13-claude-skills
claude plugin install eng-standards@ai-engineering-mastery-local
claude --plugin-dir ./13-claude-skills/plugins/eng-standards     # local testing without installing
```

Inside a session, `/plugin` manages plugins and `/reload-plugins` applies changes. Teams can pre-configure
marketplaces and enabled plugins in `.claude/settings.json` (`extraKnownMarketplaces`, `enabledPlugins`), so a
clone of the repo gets the same tooling.

## Versioning and distribution

Set `version` to pin users until you release; keep a changelog; validate in CI (`claude plugin validate --strict` plus
project 13's validator); and review plugins from third parties as you would any dependency.

# Design Patterns and Anti-Patterns

## Patterns

1. **Deterministic core, model at the edges.** Put exact logic in scripts and hooks; let Claude handle judgement and language.
2. **Progressive disclosure.** Short descriptions, focused `SKILL.md`, reference files on demand.
3. **Least privilege everywhere.** Narrow `allowed-tools`, read-only reviewers, deny rules for sensitive paths, hooks as the backstop.
4. **Fresh-context verification.** Review and test in subagents that didn't write the code.
5. **Human gates for side effects.** `disable-model-invocation: true` skills; approval-requiring tools; `ask` permission rules.
6. **Version and validate.** Treat `.claude/` and plugins as code: PR review, validators in CI, changelogs.
7. **Measure.** Compare outcomes with and without a skill or agent on a small task set before rolling it out.

## Anti-patterns

| Anti-pattern | Why it hurts | Instead |
|---|---|---|
| 600-line CLAUDE.md | Context bloat; contradictory rules; lower adherence | Short CLAUDE.md + rules + skills |
| Vague skill description ("Helps with APIs") | Never triggers, or triggers wrongly | Say what and when, with trigger phrases |
| Reviewer agent with `Edit` | Reviews turn into rewrites; risk | Read-only tools |
| Security via instructions only | Instructions can be ignored or overridden | Hooks + permissions + sandbox |
| Hooks that block on their own bugs | Wedged sessions | Fail open, except deliberate security controls |
| `allowed-tools: Bash` | Pre-approves any command | `Bash(node *)`, `Bash(git log *)` |
| Unreviewed third-party plugins | Supply-chain risk | Read the code; pin versions |

## A team rollout plan

1. Start with CLAUDE.md, permissions and two guardrail hooks (project 04).
2. Add three skills for your most repeated workflows (project 13).
3. Add reviewer subagents and a CI headless review (project 14).
4. Package everything as a plugin in an internal marketplace.
5. Collect feedback, measure, and iterate monthly.

