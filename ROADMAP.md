# Master Learning Roadmap

A self-paced path from AI fundamentals to production multi-agent systems, designed for an experienced
TypeScript / Node.js / NestJS engineer. Every module follows the same loop:

```
Read the book chapter  ->  Open the project  ->  Run the tests  ->  Do the exercises  ->  Tick the completion criteria
```

- **Books (PDF):** `docs/pdf/` (Markdown source in `docs/books/`)
- **Projects:** numbered folders at the repo root, plus `capstone-projects/`
- **Toolkit:** `claude-toolkit/` (reference configs for Claude Code)
- **Track progress:** tick boxes in [PROGRESS.md](PROGRESS.md)

Total estimated time: **~190–240 hours** (about 12–16 weeks at 15 h/week), plus **~25–35 hours** for the optional
Forward Deployed Engineer track (M17 + C4; see [FDE-TRACK.md](FDE-TRACK.md)).

## How the pieces fit

```mermaid
flowchart LR
  F[Phase A<br/>Foundations<br/>M01-M04] --> R[Phase B<br/>Retrieval<br/>M05-M08]
  R --> O[Phase C<br/>Orchestration<br/>M09-M12]
  O --> C[Phase D<br/>Claude extensibility<br/>M13-M14]
  C --> P[Phase E<br/>Production & multi-agent<br/>M15-M16]
  P --> X[Phase F<br/>Capstones<br/>C1-C3]
  X -.-> G[Phase G, optional<br/>FDE track<br/>M17 + C4]
```

## Phase A — Foundations

### M01 · AI & Machine Learning Fundamentals — 12–16 h
- **Prerequisites:** high-school algebra; TypeScript.
- **Read:** Book 01 (all chapters).
- **Project:** [`01-ai-fundamentals`](01-ai-fundamentals/) — linear/logistic regression, k-means, a neural network from scratch, metrics.
- **Exercises:** add L2 regularisation; implement mini-batch SGD; plot loss curves to CSV.
- **Done when:** you can explain gradient descent, overfitting, precision/recall, and why a hidden layer solves XOR — and all project tests pass.

### M02 · LLMs, Transformers, Tokenization & Prompt Engineering — 12–16 h
- **Prerequisites:** M01.
- **Read:** Book 02.
- **Project:** [`02-prompt-engineering`](02-prompt-engineering/) — typed prompt templates, few-shot builder, structured-output parsing, a prompt evaluation harness (mock + Claude).
- **Exercises:** write a new template + eval cases; compare two prompt variants with the harness.
- **Done when:** you can explain attention, context windows, tokens vs words, and you have an eval that catches a prompt regression.

### M03 · Claude Ecosystem — Web, Desktop, Models & API — 8–10 h
- **Prerequisites:** M02.
- **Read:** Book 03.
- **Project:** [`03-claude-playground`](03-claude-playground/) — Messages API, streaming, tool use, prompt caching, token counting, structured outputs; every script runs in mock mode without a key.
- **Exercises:** add a tool; measure cache hits; implement retry with typed errors.
- **Done when:** you can choose a model + effort level for a workload and justify it with cost numbers.

### M04 · Claude Code CLI — 8–12 h
- **Prerequisites:** M03; Claude Code installed (optional for reading).
- **Read:** Book 04; `claude-toolkit/01-cli-commands-reference.md`.
- **Project:** [`04-claude-code`](04-claude-code/) — a sample repo configured with CLAUDE.md, settings, permission rules, tested hook scripts and headless (`claude -p`) automation scripts.
- **Exercises:** add a hook that blocks edits to `migrations/`; write a headless review script.
- **Done when:** you can configure permissions, memory and hooks for a team repo, and the hook tests pass.

## Phase B — Retrieval

### M05 · Tokenization & Embeddings — 10–12 h
- **Prerequisites:** M02.
- **Read:** Book 06 ch. 1–3; Book 02 tokenization chapter.
- **Project:** [`05-tokenization-and-embeddings`](05-tokenization-and-embeddings/) — BPE tokenizer from scratch, TF-IDF and feature-hashing embeddings, cosine/dot/euclidean, optional local transformer embeddings.
- **Done when:** you can train a BPE vocabulary and explain why normalised vectors make cosine = dot product.

### M06 · Semantic Search — 10–12 h
- **Prerequisites:** M05.
- **Read:** Book 06 ch. 4–6.
- **Project:** [`06-semantic-search`](06-semantic-search/) — NestJS search API with BM25, vector and hybrid (Reciprocal Rank Fusion) search, plus offline relevance metrics (recall@k, MRR, nDCG).
- **Done when:** you can show with metrics when hybrid beats pure vector search.

### M07 · Vector Databases — 10–12 h
- **Prerequisites:** M06; Docker optional.
- **Read:** Book 06 ch. 7–9.
- **Project:** [`07-vector-databases`](07-vector-databases/) — a `VectorStore` interface with an in-memory flat index, an HNSW index built from scratch, and a pgvector adapter (Docker Compose), with recall-vs-latency benchmarks.
- **Done when:** you can explain HNSW parameters (M, efConstruction, efSearch) and pick a vector DB for a given scale.

### M08 · RAG Applications — 16–20 h
- **Prerequisites:** M05–M07.
- **Read:** Book 05 (all).
- **Project:** [`08-rag-applications`](08-rag-applications/) — NestJS RAG service: ingestion, chunking strategies, retrieval, prompt assembly with citations, answer grounding checks, RAG evaluation.
- **Done when:** your RAG service answers the sample questions with correct citations and the eval suite passes.

## Phase C — Orchestration & Agents

### M09 · LangChain.js — 8–10 h
- **Read:** Book 07 part 1. **Project:** [`09-langchain`](09-langchain/) — LCEL chains, prompt templates, output parsers, retrievers, tool calling — all runnable offline with fake models.

### M10 · LangGraph.js — 10–12 h
- **Read:** Book 07 part 2. **Project:** [`10-langgraph`](10-langgraph/) — StateGraph, conditional edges, checkpoints, human-in-the-loop `interrupt`, time-travel.

### M11 · MCP — Model Context Protocol — 10–12 h
- **Read:** Book 08. **Project:** [`11-mcp-servers`](11-mcp-servers/) — an MCP server exposing tools, resources and prompts over stdio + Streamable HTTP, tested with an in-memory client; configs for Claude Code and Claude Desktop.

### M12 · AI Agents — 12–14 h
- **Read:** Book 09. **Project:** [`12-ai-agents`](12-ai-agents/) — an agent loop from scratch (ReAct), tool registry with validation, budgets, memory, guardrails; a Claude Tool Runner variant.

## Phase D — Claude Extensibility

### M13 · Claude Skills & Plugins — 6–8 h
- **Read:** Book 10 ch. 1–3, 6. **Project:** [`13-claude-skills`](13-claude-skills/) — production-quality skills + a plugin, with a validator that lints SKILL.md frontmatter and plugin manifests.

### M14 · Subagents & Hooks — 6–8 h
- **Read:** Book 10 ch. 4–5. **Project:** [`14-claude-subagents`](14-claude-subagents/) — a subagent library, validator, and `--agents` JSON generator.

## Phase E — Production & Multi-Agent

### M15 · Multi-Agent Systems — 12–14 h
- **Read:** Book 12. **Project:** [`15-ai-multi-agent-systems`](15-ai-multi-agent-systems/) — supervisor, pipeline, debate and blackboard patterns with evaluation.

### M16 · Production AI Engineering — 12–14 h
- **Read:** Book 11. **Project:** [`16-production-ai-engineering`](16-production-ai-engineering/) — NestJS LLM gateway: retries, circuit breaker, rate limiting, semantic cache, guardrails/PII redaction, cost tracking, tracing, evals.

## Phase F — Capstones (40–60 h total)

| # | Capstone | Builds on |
|---|---|---|
| C1 | [Engineering Knowledge Assistant](capstone-projects/engineering-knowledge-assistant/) | M05–M08, M16 |
| C2 | [AI Software Engineering Assistant](capstone-projects/ai-code-reviewer/) | M03, M11–M14 |
| C3 | [Multi-Agent Development Platform](capstone-projects/multi-agent-development-platform/) | M10, M12, M15, M16 |

## Phase G — Forward Deployed Engineer track (optional, 25–35 h)

### M17 · Forward Deployed AI Engineering — 25–35 h
- **Read:** Book 13. **Project:** [`capstone-projects/forward-deployed-engagement`](capstone-projects/forward-deployed-engagement/) (C4) — use-case scoring, platform feature fit, messy-data ingestion with PII redaction, permission-aware copilot with egress guard, acceptance evals against agreed success criteria, handoff runbook. **Templates:** [`docs/fde-templates/`](docs/fde-templates/).
- **Completion criteria:** you can run a discovery interview and write a two-page scoping doc; you can explain which Claude features each cloud platform lacks and design around it; C4's `npm run eval` passes and you've done at least three of its exercises (including fixing H04 without touching the dev set).
- **Full path:** [FDE-TRACK.md](FDE-TRACK.md).

| # | Capstone | Builds on |
|---|---|---|
| C4 | [Forward-Deployed Engagement Simulation](capstone-projects/forward-deployed-engagement/) | M06, M08, M16, M17 |

## Suggested weekly schedule (15 h/week)

| Week | Modules |
|---|---|
| 1 | M01 |
| 2 | M02 |
| 3 | M03 + M04 |
| 4 | M05 |
| 5 | M06 + start M07 |
| 6 | M07 |
| 7–8 | M08 |
| 9 | M09 + M10 |
| 10 | M11 + M12 |
| 11 | M13 + M14 |
| 12 | M15 |
| 13 | M16 |
| 14–16 | Capstones |
| 17–18 | Optional: M17 + C4 (FDE track) |

## Fast tracks

- **"I need RAG at work next month":** M02 → M03 → M05 → M06 → M07 → M08 → C1.
- **"I want to master Claude Code":** M03 → M04 → M11 → M13 → M14 → C2.
- **"I'm building agents":** M02 → M03 → M10 → M12 → M15 → M16 → C3.
- **"I'm interviewing for Forward Deployed Engineer roles":** see [FDE-TRACK.md](FDE-TRACK.md) (M02 → M03 → M08 → M11 → M16 → M17 → C1 → C4).
