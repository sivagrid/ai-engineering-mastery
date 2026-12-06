# 13 · Claude Skills & Plugins

> Companion to **Book 10: Claude Skills, Subagents, Hooks and Plugins** (chapters Skills, Advanced Skills, Plugins).
> Formats verified against https://code.claude.com/docs on 2026-12-06 (Claude Code v2.1.x).

## Problem statement

Your team repeats the same workflows with Claude: API reviews against house rules, ADRs, release notes, SQL safety
checks, PR descriptions. Typing long prompts each time is slow and inconsistent. **Skills** package instructions,
reference material and scripts that Claude loads *only when relevant*. **Plugins** bundle skills, agents, hooks and
MCP servers so a whole team installs them in one step. This project contains five production-style skills, a plugin
with a local marketplace, and an offline **validator** for all of these formats.

## Learning objectives

1. Write `SKILL.md` frontmatter that makes Claude invoke the skill at the right time (`description`, `when_to_use`).
2. Use supporting files (progressive disclosure), `${CLAUDE_SKILL_DIR}`, `$ARGUMENTS` and `` !`command` `` context injection.
3. Bundle deterministic scripts that execute without being loaded into context.
4. Control invocation (`disable-model-invocation`, `user-invocable`) and pre-approve tools (`allowed-tools`).
5. Package a plugin (`.claude-plugin/plugin.json`, `skills/`, `agents/`, `hooks/hooks.json`) and publish it via a marketplace.
6. Validate everything in CI.

## Architecture

```mermaid
flowchart TB
  subgraph Project[13-claude-skills]
    subgraph Skills[.claude/skills]
      S1[api-design-review<br/>+ guidelines.md]
      S2[write-adr<br/>+ templates/ · user-only]
      S3[release-notes<br/>!git log injection]
      S4[sql-safety-check<br/>+ scripts/check-sql.mjs]
      S5[pr-description<br/>!git diff --stat]
    end
    subgraph Plugin[plugins/eng-standards]
      M[.claude-plugin/plugin.json]
      PS[skills: test-plan · incident-update]
      PA[agents: standards-reviewer]
      PH[hooks/hooks.json → scripts/no-secrets.mjs]
    end
    MK[.claude-plugin/marketplace.json]
    V[src/validate.ts + cli.ts]
  end
  MK --> Plugin
  V --> Skills & Plugin & MK
  CC[Claude Code] -->|loads descriptions at start,<br/>full SKILL.md on demand| Skills
```

## Technology stack

Claude Code (skills, plugins, hooks), Node 22 (dependency-free scripts), TypeScript + `yaml` (validator), Vitest.

## Folder structure

```
13-claude-skills/
├── .claude/skills/<5 skills>/SKILL.md (+ supporting files)
├── plugins/eng-standards/          # a complete plugin
├── .claude-plugin/marketplace.json # local marketplace listing the plugin
├── src/validate.ts · src/cli.ts    # validator
└── test/validate.test.ts           # 10 tests
```

## Environment configuration

None. Skills run inside Claude Code (which handles authentication); the validator and scripts run offline.

## Installation & running

```bash
npm install
npm test
npm run validate                 # validate skills, agents, plugin, marketplace
```

### Try the skills in Claude Code

```bash
cd 13-claude-skills
claude
> /api-design-review src/routes/orders.ts        # or just ask "review this endpoint design"
> /write-adr Use pgvector instead of a dedicated vector DB
> /release-notes v1.0.0
> is this migration safe? migrations/001.sql     # sql-safety-check triggers from its description
```

`/reload-skills` picks up edits without restarting. Type `/` to see the skill list.

### Install the plugin from the local marketplace

```bash
claude plugin validate ./plugins/eng-standards      # official validator
claude plugin marketplace add ./13-claude-skills    # from the repo root (directory containing .claude-plugin/marketplace.json)
claude plugin install eng-standards@ai-engineering-mastery-local
# or for quick local testing without installing:
claude --plugin-dir ./13-claude-skills/plugins/eng-standards
```

Plugin components are namespaced: `/eng-standards:test-plan`, agent `eng-standards:standards-reviewer`.

## Example validator output

```
All Claude extensions valid (0 warning(s)).
```

With a broken skill:

```
✖ error   .claude/skills/x/SKILL.md: frontmatter YAML does not parse (Claude Code would load the skill with NO fields): ...
✖ error   .claude/skills/x/SKILL.md: missing description — Claude cannot decide when to use the skill
✖ error   .claude/skills/x/SKILL.md: linked file not found: reference.md
```

## Key design decisions

- **Descriptions are the trigger.** Each says *what* the skill does and *when* to use it, because Claude chooses
  skills from the descriptions it sees at session start.
- **Progressive disclosure:** long reference material (`guidelines.md`, templates) lives in supporting files that
  are read only when needed, keeping `SKILL.md` short.
- **Scripts for determinism:** `check-sql.mjs` gives the same answer every time and costs no context. Claude sees only its JSON output.
- **User-only skills for side effects:** `write-adr` and `incident-update` set `disable-model-invocation: true`.
- **Validator mirrors the docs** (frontmatter fields, reserved names, path rules, the hooks.json wrapper, marketplace
  required fields) and runs in CI. It complements `claude plugin validate`.

## Troubleshooting

| Problem | Fix |
|---|---|
| Skill never triggers automatically | Improve `description` (add trigger phrases); check it's not `disable-model-invocation: true` |
| Skill loads with no settings | YAML frontmatter didn't parse; run `npm run validate` |
| `!`command`` output missing | The command failed or isn't allowed; test it in a shell first |
| Plugin hook not running | `hooks/hooks.json` must have a top-level `"hooks"` key; check `/hooks`; reload with `/reload-plugins` |
| Marketplace install fails | `marketplace.json` must be at `.claude-plugin/marketplace.json` with `name`, `owner`, `plugins` |

## Exercises

1. Write a `nestjs-module` skill that scaffolds a module (controller, service, DTOs with Zod, tests) following
   project 06's explicit `@Inject` convention. Put the conventions in `reference.md`.
2. Add `paths: ["migrations/**"]` to `sql-safety-check` so it activates when Claude touches migrations; test it.
3. Add a `context: fork` + `agent: Explore` skill that maps an unfamiliar codebase without filling the main context.
4. Add an MCP server to the plugin (`.mcp.json` inside the plugin using `${CLAUDE_PLUGIN_ROOT}`), e.g. a copy of
   project 11's server.
5. Add a GitHub Actions step that runs `npm run validate` on every PR touching `.claude/` or `plugins/`.
6. Measure: run the same API review with and without the skill on three endpoints; compare consistency of findings.
