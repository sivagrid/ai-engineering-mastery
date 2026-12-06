# CLAUDE.md Templates

> Memory format verified 2026-12-06 (https://code.claude.com/docs/en/memory).

| Template | Copy to |
|---|---|
| [nestjs-api.CLAUDE.md](claude-md-templates/nestjs-api.CLAUDE.md) | `<repo>/CLAUDE.md` for a NestJS service |
| [frontend.CLAUDE.md](claude-md-templates/frontend.CLAUDE.md) | `<repo>/CLAUDE.md` for Angular/React apps |
| [monorepo-root.CLAUDE.md](claude-md-templates/monorepo-root.CLAUDE.md) | Monorepo root; add per-package CLAUDE.md files |
| [personal.CLAUDE.md](claude-md-templates/personal.CLAUDE.md) | `~/.claude/CLAUDE.md` |
| `kit/.claude/rules/testing.md` | Path-scoped rule example (`paths:` frontmatter) |

## Writing guidelines

1. **Under 200 lines.** Move detail into `.claude/rules/*.md` (path-scoped) or skills.
2. Lead with **commands**; Claude needs them constantly.
3. Record what Claude **can't infer** or keeps getting wrong. Skip what's obvious from the code.
4. No contradictions; review CLAUDE.md in PRs like code.
5. Use `@path` imports to share content (e.g. `@AGENTS.md` if other tools read that file).
6. Personal preferences go in `~/.claude/CLAUDE.md` or `CLAUDE.local.md` (gitignored), not the team file.

## Validate

```bash
node 04-claude-code/scripts/validate-claude-config.mjs <repo>   # size, imports, settings, hooks
```
