# AI Engineering Mastery

A self-contained, offline-first AI engineering curriculum for TypeScript / Node.js / NestJS engineers:
**13 PDF books**, **16 runnable projects**, **4 capstone applications**, and a **Claude engineering toolkit**,
including an optional **Forward Deployed Engineer track** ([FDE-TRACK.md](FDE-TRACK.md)).

Everything runs locally with mock or local models, so you can learn without paid API subscriptions.
Set `ANTHROPIC_API_KEY` only when you want to try the real Claude API.

## Start here

1. Read [ROADMAP.md](ROADMAP.md) — learning sequence, prerequisites, time estimates, completion criteria.
2. Track yourself in [PROGRESS.md](PROGRESS.md).
3. Find a topic in [LEARNING-INDEX.md](LEARNING-INDEX.md) (book chapter → project) or [PROJECT-INDEX.md](PROJECT-INDEX.md).
4. Look up terms in [GLOSSARY.md](GLOSSARY.md).

## Repository layout

```
docs/books/        Markdown source of the 13 books (edit these)
docs/pdf/          Generated PDF books
docs/references/   Verified facts, source URLs, version notes
docs/cheat-sheets/ One-page summaries
docs/fde-templates/ Discovery, scoping, success-criteria, security, demo, status, pilot and handoff templates
01-...16-*/        Practical projects in learning order
capstone-projects/ Four end-to-end applications (C4: forward-deployed engagement simulation)
claude-toolkit/    Claude Code configs: skills, subagents, hooks, MCP, prompts, workflows
tools/pdf-builder/ Markdown -> PDF pipeline (headless Chrome)
```

## Requirements

| Tool | Version | Needed for |
|---|---|---|
| Node.js | 22 LTS or newer | Everything |
| npm | 10+ | Everything |
| Chrome / Edge / Chromium | any recent | Rebuilding PDFs only |
| Docker | optional | pgvector / Postgres variants |
| Python | optional (3.11+) | Optional `python/` notebooks in a few projects |

## Common commands

```bash
npm install                 # installs every project (npm workspaces)
npm test                    # runs every project's test suite
npm run typecheck           # strict TypeScript check across projects
npm run build:pdf           # regenerate all PDF books from Markdown
npm run validate:pdf        # check every PDF exists, has a TOC and expected chapters
```

Each project is also independent: `cd 08-rag-applications && npm install && npm test`.

## Conventions

- TypeScript `strict` everywhere; tests with Vitest.
- Configuration via environment variables; every project ships `.env.example` (never commit `.env`).
- `LLM_PROVIDER=mock` (default) gives deterministic, free, offline behaviour. `LLM_PROVIDER=anthropic` uses Claude.
- Claude-specific facts are verified in [docs/references/claude-verified-facts.md](docs/references/claude-verified-facts.md) (last verified 2026-12-06; cloud platforms 2026-12-09).

## Status

See [PROGRESS.md](PROGRESS.md), [EXECUTION-LOG.md](EXECUTION-LOG.md) and [NEXT-STEPS.md](NEXT-STEPS.md).
