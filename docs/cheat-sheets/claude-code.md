# Claude Code Cheat Sheet (v2.1.x)

| Task | Command |
|---|---|
| Start / continue / resume | `claude` · `claude -c` · `claude -r <name>` |
| Headless | `claude -p "…" --output-format json --max-turns 5 --allowedTools "Read" "Grep"` |
| Plan first | `Shift+Tab` → plan mode, or `claude --permission-mode plan` |
| Parallel work | `claude -w <worktree-name>` |
| Context | `/clear` · `/compact <focus>` · `/context` · `/usage` |
| Model/effort | `/model opus|sonnet|haiku|fable|opusplan` · `/effort low…max` |
| Config | `/permissions` · `/hooks` · `/mcp` · `/plugin` · `/memory` · `/status` · `claude doctor` |
| Review | `/review` · subagent `code-reviewer` |

| File | Location |
|---|---|
| Team memory | `CLAUDE.md` (< 200 lines) · `.claude/rules/*.md` (`paths:`) |
| Personal memory | `~/.claude/CLAUDE.md` · `CLAUDE.local.md` |
| Settings | `.claude/settings.json` (team) · `.claude/settings.local.json` (you) · `~/.claude/settings.json` |
| Skills | `.claude/skills/<name>/SKILL.md` · `~/.claude/skills/…` |
| Subagents | `.claude/agents/*.md` · `~/.claude/agents/*.md` |
| MCP (team) | `.mcp.json` |

Hooks: JSON on stdin · exit 2 = block (stderr reason) · PreToolUse JSON `permissionDecision: allow|deny|ask|defer` · PostToolUse/Stop `decision: "block"` + `reason`.
Ready-made kit: `claude-toolkit/kit/` (verify with `node claude-toolkit/verify-kit.mjs`).
