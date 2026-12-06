# A Complete Worked Session

This chapter walks through a realistic session in `04-claude-code/`, the kind of loop you will run daily. The
transcript is condensed; Claude's actual wording will differ.

## 1. Start and orient

```text
$ cd 04-claude-code
$ claude
[SessionStart hook] Git branch: main
                    Uncommitted files: none
                    Recent commits: d45e53b first commit
> Give me a two-paragraph tour of this repo and tell me how tests run.
```

Claude reads `CLAUDE.md` (already in context), skims `src/` and `test/`, and summarises: integer-cent money helpers,
pricing pipeline, Vitest via `npm test`. **Why this matters:** a short tour costs little and confirms Claude's
mental model matches yours before it changes anything.

## 2. Report the bug and ask for a plan

```text
> Customers say orders of exactly $50.00 still pay shipping. Don't change code yet —
  find the cause and propose a plan.
```

Claude greps for `freeShippingThreshold`, reads `pricing.ts`, finds `discounted > freeShippingThreshold`, and points
out the docstring says "at least". The plan:

1. Add a boundary test: one item at 5000 cents, no discount, so shipping should be 0.
2. Run it and watch it fail.
3. Change `>` to `>=`.
4. Run the full suite and the typecheck.

You approve, or refine: "also test 4999 cents still pays shipping".

## 3. Test first

Claude edits `test/pricing.test.ts`:

```ts
it("ships free at exactly the threshold", () => {
  expect(calculateTotal([{ sku: "BAG", unitPrice: 5000, quantity: 1 }]).shipping).toBe(0);
});
it("charges shipping just below the threshold", () => {
  expect(calculateTotal([{ sku: "BAG", unitPrice: 4999, quantity: 1 }]).shipping).toBe(599);
});
```

The `PostToolUse` quality hook runs after the edit and stays silent (no `any`, no `.only`). Claude runs
`npx vitest run test/pricing.test.ts` without a prompt, because `Bash(npx vitest *)` is allowed. The new boundary test
fails as expected.

## 4. Implement and verify

Claude changes one character in `src/pricing.ts`, removes the "KNOWN BUG" comment, then runs `npm test` and
`npm run typecheck`. All tests pass.

## 5. Guardrails in action

Suppose you ask, mid-session: "Also add an index to the orders table." Claude tries to edit
`migrations/001_init.sql`. The `protect-files` hook denies it:

```text
migrations/001_init.sql is protected (database migrations are append-only and reviewed by the DBA).
Explain the change you need instead of editing it.
```

Claude explains that a new migration file needs DBA review and drafts the SQL in the chat instead.

## 6. Commit

```text
> Commit this with a good message.
```

`Bash(git commit *)` is in `ask`, so you see the exact command and approve it. Claude writes a message describing the
behaviour change and the new tests.

## 7. Wrap up

`/usage` shows tokens and cost for the session. `/clear` before the next, unrelated task.

## What made the session efficient

| Ingredient | Effect |
|---|---|
| CLAUDE.md with commands and conventions | No time wasted discovering how to test or what "money" means |
| Plan before code | The boundary case was agreed on before editing |
| Allowed test commands | No permission prompts for the verification loop |
| Tests as the definition of done | Objective success signal |
| Hooks | Deterministic guardrails without you watching every step |

# Configuration Recipes

## Recipe 1 — Team settings for a Node/TypeScript service

`.claude/settings.json` (committed):

```json
{
  "$schema": "https://json.schemastore.org/claude-code-settings.json",
  "permissions": {
    "allow": ["Bash(npm test)", "Bash(npm run lint)", "Bash(npm run typecheck)", "Bash(npm run build)", "Bash(git status)", "Bash(git diff *)", "Bash(git log *)"],
    "ask": ["Bash(git push *)", "Bash(npm install *)", "Bash(docker *)"],
    "deny": ["Read(./.env)", "Read(./.env.*)", "Read(./secrets/**)", "Bash(rm -rf *)", "Bash(curl *)"]
  },
  "env": { "NODE_ENV": "development" }
}
```

## Recipe 2 — Personal overrides

`.claude/settings.local.json` (never committed): your preferred model and extra allowances for tools only you use.

```json
{ "model": "opus", "permissions": { "allow": ["Bash(pnpm *)"] } }
```

## Recipe 3 — Personal global preferences

`~/.claude/CLAUDE.md`:

```markdown
- I prefer small, reviewable diffs; propose a plan before multi-file changes.
- On Windows, give PowerShell commands, not bash.
- Explain trade-offs briefly when choosing between libraries.
```

## Recipe 4 — Monorepo layout

- Root `CLAUDE.md`: workspace commands, shared conventions, map of packages.
- `packages/api/CLAUDE.md` and `packages/web/CLAUDE.md`: package-specific notes, loaded when Claude works there.
- `.claude/rules/frontend.md` with `paths: ["packages/web/**"]`.
- Start sessions at the root so `.claude/settings.json` applies, or start in a package for a narrower focus.

## Recipe 5 — Read-only investigation session

```bash
claude --permission-mode plan "Investigate why the nightly job is slow; propose fixes, do not edit."
```

## Recipe 6 — CI review job (sketch)

```bash
git diff origin/main...HEAD | claude -p "Review for bugs and security issues; JSON output." \
  --output-format json --max-turns 5 --max-budget-usd 1 \
  --allowedTools "Read" "Grep" "Glob"
```

## Recipe 7 — Windows notes

- Hooks written in Node (`.mjs`) avoid bash/PowerShell differences.
- Paths in hook input may contain backslashes. Normalise with `p.replace(/\\/g, "/")` before matching.
- `~/.claude` is `%USERPROFILE%\.claude`. The managed CLAUDE.md lives in `C:\Program Files\ClaudeCode\`.
- If Git Bash is installed, Claude Code uses it for the Bash tool. Otherwise it falls back to PowerShell, so write
  commands in CLAUDE.md that work for your team's setup.

## Recipe 8 — Keeping MCP servers lean

Every enabled MCP server adds tool definitions to the context. Enable project servers in `.mcp.json` only when the
whole team needs them, keep personal servers in `local` scope, and disable unused servers from `/mcp`.

## Recipe 9 — Status line and output style

`/statusline` configures a custom status line (e.g. model, git branch, context usage). `/output-style` switches
response styles, such as more explanatory output while learning a codebase. Both are personal settings, so keep them
out of team files.

## Recipe 10 — Validating config before committing

Run project 04's validator in CI or a pre-commit hook:

```bash
node 04-claude-code/scripts/validate-claude-config.mjs path/to/repo
```

It checks strict JSON, known hook events, existing hook scripts, permission-rule syntax, CLAUDE.md size and imports,
and skill descriptions.
