# Project Index

Every project is independent: own `package.json`, `README.md`, `.env.example`, tests. All run offline by default (`LLM_PROVIDER=mock`).

| # | Project | What you build | Key tech | Book |
|---|---|---|---|---|
| 01 | [ai-fundamentals](01-ai-fundamentals/) | Linear & logistic regression, k-means, neural net (XOR / moons) from scratch, metrics | TypeScript, no ML libs | 01 |
| 02 | [prompt-engineering](02-prompt-engineering/) | Typed prompt templates, few-shot builder, JSON-output parsing with Zod, prompt eval harness | TS, Zod, Anthropic SDK | 02 |
| 03 | [claude-playground](03-claude-playground/) | Messages, streaming, tools, caching, token counting, structured outputs — each as a runnable script | `@anthropic-ai/sdk` | 03 |
| 04 | [claude-code](04-claude-code/) | A repo configured for Claude Code: CLAUDE.md, settings, permission rules, tested hooks, headless scripts | Claude Code, Node | 04 |
| 05 | [tokenization-and-embeddings](05-tokenization-and-embeddings/) | BPE tokenizer, TF-IDF & hashing embeddings, similarity metrics, optional local transformer embeddings | TS, transformers.js (optional) | 02, 06 |
| 06 | [semantic-search](06-semantic-search/) | Search API: BM25, vector, hybrid (RRF), relevance metrics | NestJS | 06 |
| 07 | [vector-databases](07-vector-databases/) | VectorStore interface: flat index, HNSW from scratch, pgvector adapter, benchmarks | TS, pg, Docker | 06 |
| 08 | [rag-applications](08-rag-applications/) | RAG service: ingest, chunk, retrieve, cite, grounding check, evaluation | NestJS | 05 |
| 09 | [langchain](09-langchain/) | LCEL chains, parsers, retrievers, tool calling with fake models | LangChain.js | 07 |
| 10 | [langgraph](10-langgraph/) | StateGraph, conditional routing, checkpoints, human approval interrupts | LangGraph.js | 07 |
| 11 | [mcp-servers](11-mcp-servers/) | MCP server with tools/resources/prompts, stdio + HTTP, in-memory client tests | MCP TS SDK | 08 |
| 12 | [ai-agents](12-ai-agents/) | ReAct agent loop from scratch, tool registry, budgets, memory, guardrails | TS, Anthropic SDK | 09 |
| 13 | [claude-skills](13-claude-skills/) | Skills + plugin + validator for SKILL.md / plugin.json | Claude Code | 10 |
| 14 | [claude-subagents](14-claude-subagents/) | Subagent library, validator, `--agents` JSON generator | Claude Code | 10 |
| 15 | [ai-multi-agent-systems](15-ai-multi-agent-systems/) | Supervisor, pipeline, debate, blackboard patterns + evaluation | TS | 12 |
| 16 | [production-ai-engineering](16-production-ai-engineering/) | LLM gateway: retries, circuit breaker, rate limit, cache, guardrails, cost, tracing, evals | NestJS | 11 |

## Capstones

| Capstone | Highlights | Stack |
|---|---|---|
| [Engineering Knowledge Assistant](capstone-projects/engineering-knowledge-assistant/) | PDF/Markdown ingestion, chunking, embeddings, vector store, hybrid search, reranking, citations, Claude, chat UI | NestJS, static web UI, optional pgvector |
| [AI Software Engineering Assistant](capstone-projects/ai-code-reviewer/) | Repo analysis, code understanding, AI review, bug heuristics, test & doc generation, MCP server, skills | NestJS, TypeScript compiler API, MCP |
| [Multi-Agent Development Platform](capstone-projects/multi-agent-development-platform/) | Planner, architect, frontend, backend, QA, reviewer agents; LangGraph orchestration; checkpoints; human approval; logs & evals | LangGraph.js, NestJS |
| [Forward-Deployed Engagement Simulation](capstone-projects/forward-deployed-engagement/) (C4) | Use-case scoring, platform feature fit, messy-data ingestion, PII redaction + egress guard, permission-aware copilot, acceptance evals with holdout split, handoff runbook | TypeScript, Zod |

## Running

```bash
cd <project>
npm install
cp .env.example .env     # optional; defaults work offline
npm test
npm start                # or the scripts listed in that README
```
