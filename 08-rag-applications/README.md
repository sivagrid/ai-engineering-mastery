# 08 · RAG Applications — A Grounded Q&A Service (NestJS)

> Companion to **Book 05: RAG — Fundamentals to Advanced Architecture**.

## Problem statement

Engineers ask the same questions about deploy windows, incident roles, API limits and security rules, and the
answers are buried in handbooks. An LLM alone will answer confidently and sometimes wrongly. This service answers
**only from the company documents**, **cites** the exact section for every claim, **abstains** when the documents
don't contain the answer, and **verifies** its own output before returning it.

## Learning objectives

1. Build the full RAG pipeline: load → chunk → embed → index → retrieve → assemble prompt → generate → verify → cite.
2. Compare chunking strategies (fixed, recursive, Markdown structure-aware) and understand their trade-offs.
3. Implement two-stage retrieval: hybrid recall (BM25 + vectors + RRF), then reranking for precision.
4. Write a RAG prompt that enforces citations, treats documents as untrusted data and permits abstention.
5. Verify grounding automatically (citation validity + lexical support per sentence).
6. Evaluate RAG with retrieval hit rate, answer accuracy, citation accuracy, groundedness and abstention accuracy.

## Architecture

```mermaid
flowchart LR
  subgraph Ingestion
    DOCS[(data/docs/*.md)] --> LOAD[loader<br/>frontmatter]
    LOAD --> CHUNK[chunking<br/>fixed · recursive · markdown]
    CHUNK --> EMB[Embedder<br/>hashing / transformers]
    CHUNK --> BM25[BM25 index]
    EMB --> VEC[(FlatIndex vectors)]
  end
  subgraph Query
    Q[question] --> RET[HybridRetriever<br/>BM25 + vector → RRF → rerank]
    BM25 --> RET
    VEC --> RET
    RET --> PROMPT[buildRagRequest<br/>indexed documents · rules]
    PROMPT --> LLM{{LlmProvider<br/>extractive mock / Claude}}
    LLM --> GROUND[checkGrounding<br/>citations · support]
    GROUND --> ANS[answer + citations + report]
  end
  API[NestJS RagController<br/>POST /ask · POST /ingest · GET /chunks · GET /health] --> Q
```

**Clean architecture:** `RagPipeline` (src/rag/pipeline.ts) has no NestJS dependency. The controller is a thin
delivery adapter, and the CLI and eval use the pipeline directly.

## Technology stack

NestJS 12, Zod 4, `@anthropic-ai/sdk` (optional live generation), Vitest, tsx. Retrieval components are copied from
projects 05–07, so this project runs on its own.

## Folder structure

```
08-rag-applications/
├── data/docs/              # 6 handbook documents (deployment, incidents, API, DB, security, on-call)
├── data/rag-eval.json      # 20 questions: 17 answerable + 3 unanswerable
├── src/
│   ├── ingestion/          # loader.ts, chunking.ts
│   ├── embeddings/         # hashing / transformers embedders (from 05)
│   ├── retrieval/          # bm25, flat-store, hybrid (RRF), retriever (two-stage)
│   ├── generation/         # prompt.ts, mock-rag.ts (extractive), grounding.ts, text-utils.ts
│   ├── llm/                # LlmProvider + Anthropic provider (from 02)
│   ├── rag/                # config.ts (Zod env), pipeline.ts, rag.module.ts (Nest)
│   ├── eval/               # rag-eval.ts, cli.ts
│   ├── main.ts · cli.ts
└── test/                   # 20 tests: ingestion, grounding, pipeline + eval thresholds, e2e API
```

## Environment configuration

| Variable | Default | Notes |
|---|---|---|
| `LLM_PROVIDER` | `mock` | `anthropic` makes Claude write the answers |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` / `ANTHROPIC_EFFORT` | — / `claude-opus-5-5` / `low` | live mode |
| `EMBEDDER` | `hashing` | `transformers` for semantic embeddings |
| `CHUNK_STRATEGY` | `markdown` | `fixed`, `recursive`, `markdown` |
| `CHUNK_SIZE` / `CHUNK_OVERLAP` | `120` / `20` | words |
| `TOP_K` | `4` | chunks passed to the generator |
| `DOCS_DIR` | `./data/docs` | point at your own Markdown |

## Installation & running

```bash
npm install
npm test
npm run ask -- "How long does a rollback take?"
npm run eval                       # compares chunking strategies
npm start                          # http://localhost:3008
```

## Example request and response

```bash
curl -X POST http://localhost:3008/ask -H "content-type: application/json" \
  -d '{"question":"Who writes customer-facing status page updates during an incident?"}'
```

```json
{
  "question": "Who writes customer-facing status page updates during an incident?",
  "answer": "Customer-facing status page updates are written by the communications lead [1]. Post a status update in the #incidents channel every 30 minutes during SEV1 incidents and every hour during SEV2 incidents [1].",
  "citations": [{ "index": 1, "chunkId": "incident-response#2", "docId": "incident-response", "title": "Incident Response", "section": "Incident Response > Communication", "snippet": "Post a status update ..." }],
  "grounding": { "grounded": true, "abstained": false, "citedIndexes": [1], "invalidCitations": [], "unsupportedSentences": [] },
  "retrieved": [{ "chunkId": "incident-response#2", "score": 1.07, "bm25Rank": 1, "vectorRank": 1 }],
  "usage": { "inputTokens": 512, "outputTokens": 48 },
  "latencyMs": { "retrieval": 4, "generation": 1 }
}
```

Unanswerable: `"What is the office wifi password?"` returns `"I don't know based on the provided documents."`
with `abstained: true` and no citations.

## Expected evaluation output (mock generator)

```
20 questions (17 answerable, 3 unanswerable), provider=mock
│ strategy    │ chunks │ retrievalHit │ answerAcc │ citationAcc │ grounded │ abstention │
│ 'fixed'     │ 10     │ '100%'       │ '100%'    │ '100%'      │ '100%'   │ '100%'     │
│ 'recursive' │ 10     │ '100%'       │ '100%'    │ '100%'      │ '100%'   │ '100%'     │
│ 'markdown'  │ 24     │ '100%'       │ '100%'    │ '100%'      │ '100%'   │ '100%'     │
```

**Be honest about what this shows:** the sample corpus is small (6 documents), so all strategies saturate at
`CHUNK_SIZE=120`. With `CHUNK_SIZE=30 CHUNK_OVERLAP=5 TOP_K=2`, differences start to appear (recursive and markdown
drop to 94% answer accuracy). Exercise 1 asks you to grow the corpus until the eval discriminates. That is exactly
what you'd do at work.

## Key design decisions

- **Markdown structure-aware chunking by default:** chunks align with topics, and citations can name the section.
- **Contextual chunk text:** the heading path is prepended before embedding (`embeddingText`), so a chunk like
  "Rollbacks take four minutes" is retrievable for "deployment rollback".
- **Two-stage retrieval:** hybrid RRF for recall, then a reranker for precision. The offline reranker is lexical
  coverage; swap in a cross-encoder or LLM scorer behind the same method.
- **Abstention is a feature:** the prompt defines an exact abstention phrase, so grounding checks and evals can
  recognise it.
- **Grounding check after generation:** cheap and deterministic. Invalid citations, uncited sentences and weakly
  supported claims are reported to the caller rather than silently returned.
- **Offline extractive generator:** keeps the whole pipeline testable without an API key. With Claude, answers are
  fluent paraphrases, and the grounding check still applies.

## Troubleshooting

| Problem | Fix |
|---|---|
| `No documents indexed` | `DOCS_DIR` wrong, or no `.md`/`.txt` files there |
| Everything abstains | Questions don't overlap the corpus wording (mock is lexical); try `EMBEDDER=transformers` and `LLM_PROVIDER=anthropic` |
| `grounded: false` with Claude | Inspect `unsupportedSentences`; tighten the prompt ("cite every sentence"), or lower `minSupport` if Claude paraphrases heavily |
| Retrieval misses obvious sections | Check `GET /chunks?docId=...`; chunks too small or too large; raise `TOP_K` |
| Answers cite the wrong section | Add the section path to chunks (already on); add a reranker; improve document headings |

## Exercises

1. **Grow the corpus** to 30+ documents (write or export your own docs). Add 30 eval questions and find the chunk size
   and strategy that maximise answer accuracy.
2. **LLM reranker:** for the top 10 candidates, ask Claude (Haiku 5.5, low effort) for a 0–3 relevance score with
   structured output; compare citation accuracy.
3. **Native citations:** in live mode, send chunks as `document` content blocks with `citations: {enabled: true}`
   (project 03, example 08) instead of `[n]` markers, and map `cited_text` back to chunks.
4. **Query rewriting:** add a step that turns follow-up questions ("and for SEV2?") into standalone queries using conversation history.
5. **LLM-as-judge faithfulness:** add an eval metric where Claude judges whether each answer sentence is supported
   by its cited chunk; compare it with the lexical `checkGrounding`.
6. **Streaming:** add `GET /ask/stream?question=` that streams the generated answer via SSE, then appends citations.
