# <Service name> (NestJS API)

<One sentence: what this service does and who calls it.>

## Commands
- `npm run start:dev` — local server on :3000
- `npm test` — unit + e2e (Vitest); must pass before commits
- `npm run typecheck` · `npm run lint`
- `npm run migration:create -- <name>` — never edit existing migrations

## Architecture
- `src/<module>/` — one Nest module per bounded context (controller → service → repository)
- `src/common/` — shared guards, filters (RFC 9457 problem details), interceptors
- Config via `ConfigModule` + Zod schema in `src/config.ts`; never read `process.env` elsewhere

## Conventions
- Constructor injection uses explicit `@Inject(Token)` (no reliance on decorator metadata)
- Validate every request body/query with Zod at the controller boundary
- Throw domain errors from `src/common/errors.ts`; the global filter maps them to HTTP
- No `any`; prefer `unknown` + narrowing. ESM imports with `.js` extensions
- Tests: `test/<module>.e2e.test.ts` uses `app.listen(0)` + `fetch`

## Workflow
- Explore → plan → implement → verify. Show a plan for multi-file changes.
- Write a failing test first when fixing bugs. Run tests + typecheck after changes and report results.
- Don't touch `migrations/`, `.env*`, lockfiles. Ask before adding dependencies.

@.claude/rules/testing.md
