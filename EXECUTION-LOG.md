# Execution Log

Chronological record of authoring sessions. Newest at the bottom.

## 2026-12-06 — Session 1

**Environment found:** Windows 11, Node 22.23.5, npm 10.9.9, Git, Chrome 158. Not installed: Python, pandoc, LaTeX, Docker, gh.
Repo had one commit with a UTF-16 README.

**Decisions**
- PDF pipeline = Node + `marked` + `highlight.js` + Mermaid rendered in headless Chrome via `puppeteer-core` (no pandoc/LaTeX available).
  Two-pass build places real page numbers in the TOC; Chrome `outline: true` adds PDF bookmarks; text is searchable.
- All projects in TypeScript; Python only as optional extras (Python not installed here, so Python code is unverified and labelled).
- npm workspaces at the root for one-command install/test; each project remains independently installable.
- Test runner: Vitest. NestJS DI needs decorator metadata → Vitest + `unplugin-swc` for Nest projects.
- Offline-first: `LLM_PROVIDER=mock` default; deterministic hashing embeddings default, optional transformers.js local model.
- Package versions checked with `npm view` on 2026-12-06: @anthropic-ai/sdk 1.17.0, @modelcontextprotocol/sdk 1.32.2,
  @langchain/langgraph 1.7.7, @langchain/core 1.5.2, langchain 1.6.10, @nestjs/core 12.6.3, typescript 7.0.2 (native) / 6.0.3, vitest 5.1.2, zod 4.6.7.

**Done**
- Folder structure, root workspace, README, ROADMAP, PROJECT-INDEX, GLOSSARY, CONTRIBUTING, book OUTLINE.
- `tools/pdf-builder` (build + validate) — tested with a sample book (TOC page numbers, Mermaid, code highlighting verified visually).
- Verified Claude Code / API facts from official docs → `docs/references/claude-verified-facts.md`.

### Milestone M01 complete (2026-12-06)
- Project `01-ai-fundamentals`: linalg, seeded RNG, datasets (+ `data/housing.csv`), preprocessing, metrics, linear/logistic regression, k-means++, MLP with backprop + SGD/Adam + gradient check, 4 demos, optional Python cross-check (unverified: no Python here). `npm test` → 21 passed; `tsc --noEmit` clean.
- Book 01: 12 Markdown files (~10.1k words) → `docs/pdf/01-AI-Fundamentals.pdf` (42 pages). Validator OK; TOC page numbers, Mermaid diagrams and code blocks visually checked.
- Strategy change: interleave book + project per module (instead of all books first) so each milestone ends validated.

### Milestone M02 complete (2026-12-06)
- Project `02-prompt-engineering`: `LlmProvider` abstraction (MockProvider heuristic + AnthropicProvider w/ typed errors + env factory using `process.loadEnvFile`), type-inferred `PromptTemplate`, few-shot selection, Zod structured output + repair loop, eval harness (checks, per-tag, regressions) + CLI + 20-case dataset. 18 tests pass; typecheck clean. Mock eval: bare 20% → described 95%.
- Book 02 (4 files, 13 chapters) → 32-page PDF, validated.
- Added `tools/scripts/check-links.mjs` (detects soft-404s on Claude docs). All 42 URLs OK.
- Pattern to reuse in later projects: copy `src/llm/*` from project 02 (independence over DRY, documented).

### Milestone M03 complete (2026-12-06)
- Project `03-claude-playground`: 9 examples (basic, streaming, manual tool loop w/ strict schema, beta toolRunner + betaZodTool, messages.parse + zodOutputFormat, prompt caching, countTokens, document citations, typed errors). Offline mode = real SDK + custom `fetch` to an in-process fake API (validates max_tokens, rejects temperature/top_p/top_k and budget_tokens, SSE streaming, caching simulation, 429 + retry-after). 15 tests pass.
- Observed SDK 1.17 facts: sends `anthropic-version: 2026-10-21`; helpers at `@anthropic-ai/sdk/helpers/zod` and `/helpers/beta/zod`.
- Book 03 → 27-page PDF, links verified.

### Milestone M04 complete (2026-12-06)
- Project `04-claude-code`: sample orders library (deliberate `>` vs `>=` boundary bug for exercise), CLAUDE.md + @import rule, `.claude/settings.json` (allow/ask/deny + 5 hooks), Node hooks (session-context, guard-bash, protect-files, post-edit-quality, audit-log) tested via real stdin/exit-code protocol, `/fix-bug` skill, `scripts/validate-claude-config.mjs` (reusable config linter), `scripts/headless-review.mjs` (claude -p JSON review; --dry-run). 24 tests; tsconfig allowJs for .mjs imports.
- Book 04 → 29 pages (added worked-session + recipes chapters after validator flagged < 25 pages).

### Projects 05 + 06 complete (2026-12-06)
- `05-tokenization-and-embeddings`: char-level BPE (train/encode/decode/Vocabulary), TF-IDF, HashingEmbedder (FNV-1a feature hashing, signed, L2), optional TransformersEmbedder (dynamic import of @huggingface/transformers, not installed by default), similarity utils. 14 tests.
- `06-semantic-search`: NestJS 12 API (BM25, vector, RRF hybrid, tag filter, Zod validation), metrics (recall@k, precision@k, MRR, nDCG), eval CLI, 25 docs + 20 qrels. Hashing results: bm25 R@5 .908, vector .908, hybrid .958. 14 tests incl. e2e over real HTTP.
- Decision: NestJS DI via explicit `@Inject(Token)` everywhere — esbuild (tsx/vitest) emits no decorator metadata; avoids SWC. Use this in all later Nest projects.

### Modules M05–M07 complete (2026-12-06)
- `07-vector-databases`: VectorStore interface; FlatIndex; HnswIndex from scratch (layers, beam search, pruning, tombstones, filter widening); PgVectorStore (HNSW cosine index, JSONB @> filters, safe identifiers); contract tests; benchmark (N=5000: flat 10.4 ms/q; HNSW ef=50 → 0.894 recall @ 0.98 ms). pgvector integration tests skip without DATABASE_URL — UNVERIFIED here (no Docker).
- Book 06 → 27 pages (added pipeline + case-study chapter).
- PDF builder: now prints unlocated TOC headings; fixed normaliser (punctuation stripped before whitespace collapse) — all books 0 unlocated.

### Milestone M08 complete (2026-12-06)
- `08-rag-applications`: framework-agnostic RagPipeline + Nest adapter; 6 handbook docs; chunking (fixed/recursive/markdown w/ heading path); two-stage retrieval (BM25+vector RRF → coverage reranker); RAG prompt w/ untrusted-doc rule, [n] citations, exact abstention phrase; extractive offline generator; grounding checker; Zod config; eval (hit/answer/citation/grounded/abstention) — 100% offline on small corpus (documented honestly; discriminates at small chunk sizes). 20 tests.
- Book 05 → 25 pages.

### Projects 09 + 10 complete (2026-12-06)
- `09-langchain`: ChatPromptTemplate, LCEL (pipe/Sequence/Parallel/Lambda/Passthrough), batch, stream, JSON+Zod structured output, custom Embeddings + BaseRetriever + RAG chain, tools + v1 `createAgent`; tests with FakeListChatModel/FakeToolCallingModel (exported from `langchain`). 12 tests.
- Verified gotchas: ChatAnthropic default model is claude-sonnet-4-6 (always set model); default disabled thinking not sent; no sampling params.
- `10-langgraph`: change-approval StateGraph (conditional edges, interrupt + Command resume, rejection), review loop with budget, `FileCheckpointSaver` (MemorySaver subclass, atomic JSON) surviving restart, getStateHistory. Node names must not equal state keys. 7 tests.

### Book 07 complete (2026-12-06)
- 4 files incl. worked hand-built agent graph (MessagesAnnotation, bindTools, ToolNode, approval interrupt, streamMode) + observability; 26 pages.

### Milestone M11 complete (2026-12-06)
- `11-mcp-servers`: KnowledgeBase domain + `createKbServer` (registerTool x3 w/ Zod input/output schemas + annotations, registerResource static + ResourceTemplate w/ list, registerPrompt x2 incl. embedded resource), stdio entry (stderr logging), stateless Streamable HTTP (Express, bearer token, 405 for GET/DELETE), demo client, configs for Claude Code/Desktop, build to dist (tsconfig.build rootDir). Smoke-tested raw JSON-RPC initialize (protocol 2025-11-25). 12 tests.
- Book 08 → 28 pages (incl. own-host worked example + deployment). Verified API fields: `authorization_token` (MCP connector), `sendResourceListChanged`, ResourceTemplate `complete`.

### Milestone M12 complete (2026-12-06)
- `12-ai-agents`: provider-neutral loop (Agent) w/ step+token budgets, refusal/error handling, parallel tool execution, deny-by-default approvals for sideEffects tools, redact() + guardToolOutput() (wrap + injection flag), windowMessages (no orphan tool results), NoteStore long-term memory, TraceEvent stream; ToolRegistry (z.toJSONSchema, validation, timeout, truncation, errors-as-results); ClaudeAgentModel adapter (groups tool_results); ScriptedModel; IncidentReasoner offline policy; incident tools. 17 tests.
- Book 09 → 25 pages (incl. case study + archetypes + cost chapter). Verified Agent SDK `query({prompt, options:{allowedTools, permissionMode, maxTurns}})`; Managed Agents overview URL.

### Milestones M13 + M14 complete (2026-12-06)
- `13-claude-skills`: 5 skills (api-design-review + guidelines.md, write-adr user-only + template, release-notes w/ !git injection, sql-safety-check + check-sql.mjs script, pr-description), plugin `eng-standards` (manifest, 2 skills, standards-reviewer agent, hooks.json → no-secrets.mjs), local marketplace (.claude-plugin/marketplace.json; schema verified: name/owner/plugins required; entries name+source), validator (skills/agents/hooks/plugins/marketplace) + CLI. 10 tests.
- `14-claude-subagents`: 7 agents (architect, code-reviewer, security-auditor, migration-reviewer, test-writer, debugger, docs-writer), parse/validate (incl. read-only reviewer policy), `--agents` JSON generator, parallel headless review recipe. 8 tests.
- Book 10 → 27 pages.
- Fixed: heredoc swallowed backslash in a regex (no-secrets.mjs) — prefer Write tool for files containing backslashes.

### Project 15 complete (2026-12-06)
- Six patterns (single, pipeline, parallel, supervisor, debate, blackboard) behind one Specialist interface; rule-based + ClaudeSpecialist; CostMeter; labelled benchmark (6 tasks). Offline: single R=0.45; specialists R=1.0 P=0.79; debate P=0.85; supervisor fewer tokens; blackboard most calls. 9 tests.

### Book 12 complete (2026-12-06)
- 4 files: reference architectures, when MAS helps, 6 patterns w/ project-15 numbers, shared state, LangGraph orchestration, HITL, eval, failure modes, C3 case study, NFRs (latency/cost worked example/security/data), agent platform, designing for change, research-assistant case study. 27 pages.

### Project 16 complete (2026-12-06)
- LlmGateway core (token-bucket rate limit, daily quota, PII redaction, injection flag/block, size limit, tenant-scoped cache, single-flight coalescing, circuit breaker per route, timeout, retry w/ jitter on retryable only, fallback chain, JSON-key output validation, cost metering, metrics/tracing/logs) + Nest adapter (Bearer key→tenant, Zod, RFC 9457 problem details, Retry-After, server-timing, /metrics, /v1/usage), Dockerfile (non-root) + compose. Load test: 30% failures → 100% success; 300 req → ~83 upstream calls. 19 tests. Docker build not verified (no Docker).

### Book 11 complete — ALL 12 BOOKS DONE (2026-12-06)
- Book 11: architecture, reliability, cost, latency, security (OWASP mapping), observability, case study (RAG to prod), testing strategies, evals in CI, deployment, governance, readiness checklist. 25 pages.

### Phase 4 complete: Claude toolkit (2026-12-06)
- 14 guides + claude-md-templates (4) + kit/.claude (settings.json w/ 8 hooks incl. new format-on-edit + stop-tests-gate w/ loop guard, 3 skills, 5 agents, rules) + mcp-configs. verify-kit.mjs runs 04+13 validators and hook protocol checks: all pass. Links OK.

### Capstone C1 complete (2026-12-06)
- Markdown + PDF (page-aware) ingestion, upload/delete API, idempotent per-doc re-ingest, persisted chunk index, hybrid RRF + rerank, cited answers w/ page numbers, grounding report, follow-up condensing (heuristic/Haiku), Claude streaming w/ cached system prompt, SSE chat UI (verified in browser), eval 7/7, 15 tests. Sample PDF generated by scripts/make-sample-pdf.mjs.

### Capstone C2 complete (2026-12-06)
- TS compiler API analysis (functions/classes/exports/imports graph/TODOs/cyclomatic complexity), 9 AST bug rules (all planted bugs found), unified-diff review (changed lines only, verdict, CI exit code), Vitest scaffold + API docs generation, Template/Claude CodeModel (Claude review via messages.parse+Zod), CodeAssistant facade, MCP server (6 read-only tools + resource; stdio initialize verified), Nest API, CLI, .mcp.json + 2 skills + reviewer agent (validated). 16 tests.

### Capstone C3 complete (2026-12-06)
- LangGraph: planner → architect → architecture gate (interrupt; reject → feedback to architect) → frontend ∥ backend → qa → reviewer → owner-routed bounded fix loop → release gate (writes workspace). Typed Zod artefacts, reducers, FileCheckpointSaver (restart-safe), JSONL logging, evaluate(), TemplateTeam (deterministic; first-pass validation omission exercises fix loop) + ClaudeTeam (structured outputs), Nest /runs API, CLI demo/eval (3/3 released, 100% coverage). Generated workspace typechecks under strict TS. Fixed: node name "qa" vs state key → qaReport; vitest include restricted to test/. 10 tests.

### Phase 6 complete: QA + completion (2026-12-06)
- Added LEARNING-INDEX.md (generated by tools/scripts/generate-learning-index.mjs), 5 cheat sheets (docs/cheat-sheets), removed empty docs/tutorials + docs/diagrams, `.github/workflows/ci.yml` (Node 22: npm ci, typecheck, test, verify-kit, 04 validator).
- Final QA from the repo root: `npm test` 19 workspaces, 272 passed / 4 skipped (pgvector, needs DATABASE_URL); `npm run typecheck` exit 0; `validate:pdf` 12/12 OK; check-links 105 URLs, 0 broken; verify-kit 7/7; project-04 validator OK; secret scan clean (only a dummy key in a hook test); `.env` gitignored.
- Fixed: 04 validator inspects cwd, so the CI step uses `working-directory: 04-claude-code`.
- Not verified (environment): Python scripts, Docker (pgvector tests, project 16 image), live Claude API calls, CI on GitHub (not pushed).

### FDE track added (2026-12-09)
- Book 13 *Forward Deployed AI Engineering* (16 chapters + interview/exercises/references; 36 pages, ~8.6k words): role, lifecycle, discovery, use-case scoring, success criteria and evals as the contract, customer platforms (verified table), data access and security reviews, prototyping, enterprise integration, unfamiliar codebases, demos, pilot to production, handoff, communication, Harborline case study, anti-patterns.
- Verified cloud-platform facts appended to docs/references/claude-verified-facts.md (Claude Platform on AWS, Bedrock, Google Cloud Anthropic-managed, Vertex, Foundry; feature availability; model-ID formats), source: Anthropic platform-availability reference + official platform pages, 2026-12-09.
- docs/fde-templates/ (10 templates), docs/cheat-sheets/fde.md, FDE-TRACK.md; ROADMAP Phase G (M17 + C4), PROJECT-INDEX, README, GLOSSARY (+7 terms), PROGRESS, LEARNING-INDEX (generator maps Book 13 → M17).
- Capstone C4 forward-deployed-engagement: use-case scoring with vetoes, platform feature fit + model-ID formats, RFC 4180 CSV parser, date normalisation, policy supersession, PII redaction before indexing, egress guard, ACL-first BM25, copilot with abstention and citation filtering, acceptance eval vs. success-criteria.json with dev/holdout split and failure diagnosis, acceptance report + handoff runbook generation. 34 tests.
- First eval run scored 75% correctness; fixed real issues (headings missing from prompt, tickets outranking policies, weak-evidence answers on permission questions, ticket questions echoed as answers, stemming gaps). Added a 6-question holdout split after tuning: dev 22/22, holdout 5/6 (H04 paraphrase miss kept as the documented motivation for embeddings).
- QA: npm test 20 workspaces, 306 passed / 4 skipped; typecheck clean; 13/13 PDFs valid; 109 URLs, 0 broken; verify-kit OK.
