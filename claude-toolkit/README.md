# Claude Engineering Toolkit

Reference guides plus a **ready-to-copy `.claude/` kit**. Claude-specific formats were verified against official
Anthropic docs on **2026-12-06** (Claude Code v2.1.x). Re-check `docs/references/claude-verified-facts.md` and the
linked docs when versions change.

| # | Item | File |
|---|---|---|
| 1 | Claude Code CLI commands reference | [01-cli-commands-reference.md](01-cli-commands-reference.md) |
| 2 | Claude model selection guide | [02-model-selection-guide.md](02-model-selection-guide.md) |
| 3 | Claude Desktop configuration guide | [03-claude-desktop-configuration.md](03-claude-desktop-configuration.md) |
| 4 | CLAUDE.md templates | [04-claude-md-templates.md](04-claude-md-templates.md) + `claude-md-templates/` |
| 5 | Prompt engineering templates | [05-prompt-templates.md](05-prompt-templates.md) |
| 6 | Context engineering guide | [06-context-engineering-guide.md](06-context-engineering-guide.md) |
| 7 | Custom skills examples | [07-custom-skills-examples.md](07-custom-skills-examples.md) + `kit/.claude/skills/` |
| 8 | Subagent definitions | [08-subagent-definitions.md](08-subagent-definitions.md) + `kit/.claude/agents/` |
| 9 | Hook examples | [09-hook-examples.md](09-hook-examples.md) + `kit/.claude/hooks/` |
| 10 | MCP configuration examples | [10-mcp-configuration-examples.md](10-mcp-configuration-examples.md) + `mcp-configs/` |
| 11 | Code review workflows | [11-code-review-workflows.md](11-code-review-workflows.md) |
| 12 | Debugging workflows | [12-debugging-workflows.md](12-debugging-workflows.md) |
| 13 | Parallel development workflows | [13-parallel-development-workflows.md](13-parallel-development-workflows.md) |
| 14 | Token and cost optimisation | [14-token-cost-optimization.md](14-token-cost-optimization.md) |

## The kit

```
kit/
├── CLAUDE.md                    # NestJS API template (edit the placeholders)
└── .claude/
    ├── settings.json            # permissions + 8 hooks
    ├── hooks/*.mjs              # Node hooks (cross-platform)
    ├── rules/testing.md         # path-scoped rule
    ├── skills/                  # nestjs-module, explain-codebase, commit-message
    └── agents/                  # architect, code-reviewer, security-auditor, test-writer, debugger
```

Install into a repository:

```powershell
Copy-Item -Recurse claude-toolkit/kit/.claude <repo>/
Copy-Item claude-toolkit/kit/CLAUDE.md <repo>/CLAUDE.md
```

```bash
cp -r claude-toolkit/kit/.claude <repo>/ && cp claude-toolkit/kit/CLAUDE.md <repo>/
```

Then edit `CLAUDE.md`, review `settings.json` (especially the Stop test gate's command), and run:

```bash
node claude-toolkit/verify-kit.mjs           # validates the kit and runs hook unit tests
```
