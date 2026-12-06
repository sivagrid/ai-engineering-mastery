# <Company> monorepo

## Layout
- `apps/api` (NestJS) · `apps/web` (Angular/React) · `packages/*` shared libraries
- Each app/package has its own CLAUDE.md with local commands and conventions

## Commands (root)
- `npm install` (workspaces) · `npm test` · `npm run typecheck` · `npm run build`
- Run a single workspace: `npm test -w apps/api`

## Cross-cutting rules
- Shared types live in `packages/contracts`; change them first, then consumers
- Breaking changes to a package need a changeset (`npx changeset`)
- Never import from another app directly; go through a package

## Workflow
- Prefer working inside one workspace per task; start sessions in that folder when possible
- Parallel tasks: one git worktree per task (`claude -w <name>`)
