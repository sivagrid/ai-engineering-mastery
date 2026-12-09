# Next Steps (continuation checkpoint)

> If you are a new Claude session resuming this work: read this file, then `PROGRESS.md`, then the latest
> entry in `EXECUTION-LOG.md`. Do not rely on any earlier conversation. Never overwrite completed work.

## Resume procedure
1. `npm install` at the repo root (workspaces: `0*-*`, `1*-*`, `capstone-projects/*`, `tools/*`). Re-run after adding a project.
2. Check status: `npm test`, `npm run validate:pdf`, `node tools/scripts/check-links.mjs`.
3. Continue with the first pending item. After each milestone: update PROGRESS.md, append EXECUTION-LOG.md, update this file.

## Conventions established (follow them)
- Module = project + book, built and validated together.
- Project template: copy `tsconfig.json` from 01; package.json scripts `test` (vitest run), `typecheck` (tsc --noEmit), `demo`/`start`; `.env.example`; README sections per CONTRIBUTING.md.
- LLM access: copy `02-prompt-engineering/src/llm/*` (LlmProvider, MockProvider, AnthropicProvider, factory) — default `LLM_PROVIDER=mock`.
- For raw SDK demos use the mock-fetch approach from `03-claude-playground/src/mock/mock-api.ts`.
- Books: `docs/books/NN-slug/book.json` + md files (one H1 per chapter; several H1s per file OK). Build `node tools/pdf-builder/build.mjs NN`, validate `node tools/pdf-builder/validate.mjs` (min 25 pages), links `node tools/scripts/check-links.mjs docs/books/NN-slug`.
- Claude facts: only from `docs/references/claude-verified-facts.md` (re-verify if unsure).

## Done
- Phase 1 (structure, roadmap, indexes, PDF pipeline, verified facts).
- Modules M01–M04 (projects 01–04 + books 01–04).

## Pending work (in order)
1. ~~M05, M06, M07 + Book 06~~ done.
5. ~~M08 + Book 05~~ done.
6. ~~M09/M10 + Book 07~~ done.
7. ~~M11 + Book 08, M12 + Book 09~~ done.
8. ~~M13/M14 + Book 10~~ done.
9. ~~M15 + Book 12, M16 + Book 11~~ done. ALL BOOKS + PROJECTS 01-16 DONE.
10. ~~claude-toolkit~~ done.
11. ~~Capstones C1–C3~~ done.
12. ~~LEARNING-INDEX, CI workflow, final QA, COMPLETION-REPORT.md~~ done (2026-12-06). BUILD COMPLETE.
13. ~~FDE track: Book 13, C4, templates, FDE-TRACK.md~~ done (2026-12-09).

## Optional follow-ups
- Verify with Docker: `DATABASE_URL=... npm test -w 07-vector-databases` (pgvector) and `docker compose up --build` in 16-production-ai-engineering.
- Push to GitHub to run `.github/workflows/ci.yml`.
- Run a live smoke test with `LLM_PROVIDER=anthropic` (needs ANTHROPIC_API_KEY; costs money).

## Expansion candidates (if time allows)
- C4: add embeddings to fix holdout H04 (exercise 2); an HTTP/sidebar API if wanted.
- Books 02 (~5.9k words) and 03 (~4.3k words) could get more worked examples.
