# Contributing / Authoring Guide

This repository is a personal curriculum, but it is organised so it can be extended safely.

## Rules
1. **No secrets.** Never commit `.env`, API keys or personal data. Use `.env.example`.
2. **Offline first.** Every project must pass `npm test` with no network and no API key (`LLM_PROVIDER=mock`).
3. **Strict TypeScript.** `strict: true`, no `any` without a comment explaining why.
4. **Verified facts only.** Claude/MCP/LangChain API details must be checked against official docs; record the source URL and date in `docs/references/`.
5. **Small milestones.** After each milestone update `PROGRESS.md`, `EXECUTION-LOG.md`, `NEXT-STEPS.md`.

## Books
- Source: `docs/books/NN-slug/*.md`, one H1 per chapter, files sorted by name.
- `book.json`: `number`, `title`, `subtitle`, `lastVerified`, `output`, `projects`.
- Diagrams: fenced ```mermaid blocks (rendered to SVG in the PDF).
- Build: `npm run build:pdf` (or `node tools/pdf-builder/build.mjs 05` for one book); validate with `npm run validate:pdf`.

## Projects
Each project folder contains: `README.md` (problem, objectives, architecture diagram, stack, structure, setup,
examples, troubleshooting, exercises, expected output), `package.json`, `tsconfig.json`, `.env.example`, `src/`, `test/`.

Scripts every project provides: `test`, `typecheck`, and `start` or `demo`.
