# Orders Service (Claude Code demo repo)

Small TypeScript library that prices e-commerce orders. Used to practise Claude Code workflows.

## Commands
- `npm test` — Vitest (must pass before any commit)
- `npm run typecheck` — strict TypeScript
- `npm run lint:config` — validates `.claude/` configuration

## Architecture
- `src/money.ts` — integer-cent money helpers. **Never use floating point for money.**
- `src/pricing.ts` — order total: subtotal → discount → tax → shipping.
- `src/errors.ts` — `DomainError` subclasses; throw these, never plain `Error`.

## Conventions
- TypeScript strict; no `any` (use `unknown` + narrowing). ESM imports with `.js` extensions.
- Pure functions in `src/`; no I/O. Every exported function has a unit test in `test/`.
- Test names describe behaviour: `it("applies the discount before tax")`.

## Workflow rules for Claude
- Explore → plan → implement → verify. For non-trivial changes, show the plan first.
- Write or update a failing test before fixing a bug.
- Run `npm test` and `npm run typecheck` after changes; report results honestly.
- Do not edit `migrations/`, `.env*`, `package-lock.json` or `.claude/settings.json` (hooks enforce this).

@.claude/rules/testing.md
