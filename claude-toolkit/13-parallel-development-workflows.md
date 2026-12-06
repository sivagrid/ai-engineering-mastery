# Parallel Development Workflows

## Options

| Mechanism | Use for |
|---|---|
| `claude -w <name>` (git worktree per session) | Several features at once without file conflicts |
| `claude --bg "<task>"` + `claude agents` | Fire-and-forget background tasks you check later |
| Subagents within a session | Parallel research or reviews returning summaries |
| Headless `claude -p` jobs | Batch work across many repos or files in CI |

## Worktree playbook

```bash
claude -w feature-invoices      # session A
claude -w fix-rounding          # session B (another terminal)
```

1. **Split by ownership:** tasks must not touch the same files. Name the paths each session owns in its brief.
2. **Write precise briefs:** goal, constraints, files in scope, definition of done (tests to pass).
3. **Shared contracts first:** if two tasks depend on a shared type or API, land that change first.
4. **Review each branch's diff** before merging. Run the full test suite after merging.
5. **Clean up** finished worktrees.

## Brief template

```text
Task: <one sentence>.
Scope: only files under <paths>. Do not modify <shared files>.
Done when: <tests/commands> pass and <behaviour> is demonstrated.
Constraints: <conventions, no new dependencies, etc.>
Report: summary of changes, test output, open questions.
```

## Fan-out headless pattern

```bash
for svc in orders billing search; do
  (cd services/$svc && claude -p "Upgrade zod to v4 following MIGRATION.md; run tests; report JSON." \
     --output-format json --max-turns 20 --allowedTools "Read" "Edit" "Bash(npm test)" > ../../reports/$svc.json) &
done
wait
```

Bound every parallel job (`--max-turns`, `--max-budget-usd`), and review every resulting diff.
