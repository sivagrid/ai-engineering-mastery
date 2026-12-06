# Custom Skills Examples

> Format verified 2026-12-06 (https://code.claude.com/docs/en/skills). Book 10 covers the theory; project 13 has tests and a validator.

## Ready-to-copy skills

| Skill | Location | Shows |
|---|---|---|
| `nestjs-module` | `kit/.claude/skills/nestjs-module/` | `$ARGUMENTS`, supporting `conventions.md`, narrow `allowed-tools` |
| `explain-codebase` | `kit/.claude/skills/explain-codebase/` | `context: fork` + `agent: Explore` (keeps the main context clean) |
| `commit-message` | `kit/.claude/skills/commit-message/` | `` !`git diff --cached` `` dynamic context |
| `api-design-review` | `13-claude-skills/.claude/skills/` | Reference file (guidelines) for consistent reviews |
| `write-adr` | `13-claude-skills/.claude/skills/` | `disable-model-invocation: true` for a file-writing workflow |
| `release-notes`, `pr-description` | `13-claude-skills/.claude/skills/` | Git context injection |
| `sql-safety-check` | `13-claude-skills/.claude/skills/` | Bundled deterministic script via `${CLAUDE_SKILL_DIR}` |

## Install

```bash
# project (shared with the team)
cp -r claude-toolkit/kit/.claude/skills/nestjs-module <repo>/.claude/skills/
# personal (all projects)
cp -r claude-toolkit/kit/.claude/skills/explain-codebase ~/.claude/skills/
```

Then `/reload-skills` (or restart) and type `/` to see them.

## Template

```markdown
---
description: <What it does>. Use when <trigger situations / phrases>.
argument-hint: "[arg]"
allowed-tools: Read Grep Glob            # narrow; e.g. Bash(npm test) not Bash
# disable-model-invocation: true         # if it writes files, deploys, or sends messages
---

# <Title>: $ARGUMENTS

1. <Concrete step>
2. <Concrete step — reference [reference.md](reference.md) when detail is needed>
3. <Verification step and output format>
```

## Validate

```bash
npx tsx 13-claude-skills/src/cli.ts <dir-containing-.claude>
```
