# Capstone 1 · Engineering Knowledge Assistant

> Builds on projects 05–08 and 16; theory in Books 05, 06 and 11.

## Problem statement

Engineers waste time hunting through runbooks, policies and postmortems, many of them PDFs. They need an assistant
that answers questions **from company documents only**, cites the exact section or **PDF page**, understands
follow-up questions, says "I don't know" when the documents don't cover something, and lets them add documents
themselves.

## Features

| Feature | Implementation |
|---|---|
| Document ingestion | Markdown/text (frontmatter, heading-aware chunks) and **PDF** (per-page text via `pdf-parse`, page-aware chunks) |
| Upload & removal | `POST /documents` (base64 JSON), `DELETE /documents/:docId`; idempotent re-ingestion per document |
| Chunking & embeddings | Structure-aware chunks with heading paths; hashing embeddings (offline) or transformers.js |
| Vector store | Exact flat index (project 07) with persisted chunk index (`data/runtime/index.json`); swap in pgvector via the `VectorStore` interface for large corpora |
| Hybrid search | BM25 + vectors fused with RRF |
| Reranking | Query-coverage reranker over fused candidates |
| Citations | `[n]` markers mapped to doc, section, source file and **page** |
| Grounding | Automatic check: valid citations, cited sentences supported, abstention detection |
| Claude integration | Streaming answers (Opus 5.5, cached system prompt) + follow-up condensing (Haiku 5.5) |
| Chat interface | Single-page UI with SSE streaming, sources panel, upload |
| Evaluation | `npm run eval`: 7 cases incl. PDF page citations and an unanswerable question |

## Architecture

```mermaid
flowchart TB
  subgraph Ingest
    MD[.md / .txt] --> L[loaders.ts]
    PDF[.pdf] -->|pdf-parse per page| L
    UP[POST /documents] --> L
    L --> CH[chunks + heading path / page]
    CH --> IDX[HybridRetriever<br/>BM25 + vectors]
    CH --> PERSIST[(data/runtime/index.json)]
  end
  subgraph Chat
    UI[public/index.html] -->|GET /chat/stream SSE| API[AssistantController]
    API --> SES[SessionStore<br/>last 10 turns]
    API --> KA[KnowledgeAssistant.chat]
    KA --> CON[condense follow-up<br/>Haiku / heuristic]
    CON --> RET[retrieve: RRF → rerank → top-k]
    IDX --> RET
    RET --> PR[RAG prompt<br/>untrusted docs · citations · abstain]
    PR --> GEN[AnswerModel.stream<br/>Claude / extractive mock]
    GEN --> GR[checkGrounding]
    GR -->|events: query, sources, token*, done| UI
  end
```

## Technology stack

NestJS 12 (REST + `@Sse`), `@anthropic-ai/sdk` (streaming, prompt caching), `pdf-parse` 2, Zod 4, vanilla
HTML/JS UI, Vitest. `puppeteer-core` (dev only) regenerates the sample PDF.

## Folder structure

```
engineering-knowledge-assistant/
├── data/docs/              # 6 Markdown handbooks + postmortem-2025-11-checkout.pdf (2 pages)
├── data/eval.json          # evaluation questions
├── public/index.html       # chat UI
├── scripts/make-sample-pdf.mjs
├── src/
│   ├── assistant.ts        # config, AnswerModel (mock/Claude), KnowledgeAssistant
│   ├── api.module.ts       # REST + SSE + upload + UI
│   ├── ingestion/          # loaders (md/pdf), chunking
│   ├── retrieval/ · embeddings/ · generation/ · llm/   # from project 08
│   ├── main.ts · cli.ts
└── test/                   # 15 tests (assistant + e2e)
```

## Environment configuration

| Variable | Default | Notes |
|---|---|---|
| `PORT` | `3101` | |
| `LLM_PROVIDER` | `mock` | `anthropic` for Claude answers |
| `ANTHROPIC_API_KEY` | — | live mode |
| `ANTHROPIC_MODEL` / `ANTHROPIC_FAST_MODEL` | `claude-opus-5-5` / `claude-haiku-5-5` | answers / follow-up condensing |
| `EMBEDDER` | `hashing` | `transformers` after `npm i @huggingface/transformers` |
| `DOCS_DIR` / `INDEX_FILE` | `./data/docs` / `./data/runtime/index.json` | |
| `CHUNK_SIZE` / `TOP_K` | `120` / `4` | words / chunks per answer |

## Installation & running

```bash
npm install
npm test
npm run eval                 # 7/7 expected offline
npm run ask -- "What was the root cause of the checkout outage?"
npm start                    # open http://localhost:3101
```

Delete `data/runtime/index.json` (or run `npm run ingest`) after changing documents on disk.

## Example requests and responses

```bash
curl -s -X POST http://localhost:3101/chat -H "content-type: application/json" \
  -d '{"message":"Why did the canary not catch the checkout outage?"}'
```

```json
{
  "sessionId": "2cc5…",
  "answer": "Contributing factors The canary ran for only 10 minutes at 2% traffic, which was below peak load, so the pool exhaustion did not appear [1].",
  "standaloneQuestion": "Why did the canary not catch the checkout outage?",
  "citations": [{ "index": 1, "docId": "postmortem-2025-11-checkout", "section": "Postmortem: Checkout outage, 18 November 2025 › page 2", "source": "postmortem-2025-11-checkout.pdf", "page": 2, "snippet": "…" }],
  "grounding": { "grounded": true, "abstained": false, "citedIndexes": [1], "invalidCitations": [], "unsupportedSentences": [] }
}
```

Follow-up in the same session: `{"sessionId":"2cc5…","message":"and what about Fridays?"}` after a deploy-window
question returns `standaloneQuestion: "When are production deploys allowed? — follow-up: and what about Fridays?"`.

Streaming: `GET /chat/stream?q=...&sessionId=...` emits `session`, `query`, `sources`, many `token` events, then `done`.

Upload: `POST /documents {"filename":"runbook.pdf","contentBase64":"..."}` → `{"docId":"runbook","chunks":12}`.

## Key design decisions

- **Pages are first-class citations** for PDFs. Engineers trust answers they can check on the cited page.
- **Idempotent ingestion by document:** re-uploading replaces that document's chunks, so there are no duplicates.
- **Offline-first:** the extractive mock and hashing embeddings make every test deterministic. Claude improves
  fluency and paraphrase handling in live mode, behind the same `AnswerModel` interface.
- **Prompt caching** on the stable system prompt in live mode; a fast model only for condensing.
- **Grounding report returned to the UI**, so users see when an answer isn't fully supported.
- **Persisted chunks, recomputed vectors:** cheap with hashing embeddings. For large corpora or transformer
  embeddings, store vectors in pgvector (project 07 adapter).

## Troubleshooting

| Problem | Fix |
|---|---|
| New files on disk not found | Delete `data/runtime/index.json` or `npm run ingest` |
| PDF upload says "no extractable text" | Scanned PDF; OCR is out of scope (exercise) |
| Answers abstain too often (mock) | The mock is lexical; try `LLM_PROVIDER=anthropic` and `EMBEDDER=transformers` |
| Upload fails with 413 | Body limit is 20 MB (see `main.ts`) |
| SSE stops early behind a proxy | Disable proxy buffering for `/chat/stream` |

## Exercises

1. Replace the flat index with project 07's `PgVectorStore` and persist vectors; benchmark startup time.
2. Add per-document ACLs (frontmatter `acl:`) and a user header; filter at retrieval (Book 05, exercise 4).
3. Use Claude's native document citations for PDFs (send the page text as `document` blocks with citations enabled).
4. Add an LLM reranker on the top 10 candidates in live mode and extend `data/eval.json` to measure it.
5. Add "thumbs up/down" feedback to the UI, store it, and turn negative feedback into new eval cases.
6. Containerise with a Dockerfile like project 16's and mount `data/` as a volume.
