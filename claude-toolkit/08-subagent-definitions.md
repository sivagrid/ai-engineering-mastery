# Subagent Definitions

> Format verified 2026-12-06 (https://code.claude.com/docs/en/sub-agents). Project 14 has the full library, validator and `--agents` generator.

| Agent | Model | Tools | Role |
|---|---|---|---|
| `architect` | opus | Read, Grep, Glob · `permissionMode: plan` | Plans and trade-offs, no code |
| `code-reviewer` | sonnet | Read, Grep, Glob, Bash | Correctness/tests/security review; never edits |
| `security-auditor` | opus · `effort: high` | Read, Grep, Glob | Security review with exploit scenarios |
| `test-writer` | sonnet | + Write, Edit, Bash | Writes tests; reports real bugs instead of weakening tests |
| `debugger` | inherit | + Edit, Bash | Reproduce → hypothesise → confirm → minimal fix |
| `migration-reviewer` | sonnet | Read, Grep, Glob | Zero-downtime migration safety (project 14) |
| `docs-writer` | haiku | + Write, Edit | Docs derived from code (project 14) |

Copies of the first five are in `kit/.claude/agents/`.

## Template

```markdown
---
name: <kebab-name>
description: <Role>. Use proactively <when> / Use when <situations>.
tools: Read, Grep, Glob          # omit to inherit all tools
model: sonnet                    # sonnet | opus | haiku | fable | inherit | full id
# permissionMode: plan
# effort: high
# isolation: worktree
---

You are <role>. <Hard constraints, e.g. "You never edit files.">

When invoked:
1. <step>
2. <step>
Output: <exact format>. Finish with <verdict>.
```

## Delegation prompts that work

- "Use the **architect** subagent to plan adding SSO; don't write code yet."
- "Run **code-reviewer** and **security-auditor** in parallel on the current diff and merge their findings."
- "This test fails: <output>. Delegate to the **debugger** subagent."
