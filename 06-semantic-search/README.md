# 06 · Semantic Search API (NestJS)

> Companion to **Book 06**, chapters Lexical Search, Semantic Search, Hybrid Search and Search Evaluation.

## Problem statement

An internal engineering knowledge base needs search that finds answers whether the user types the exact term
("HTTP 429") or describes the problem in different words ("undo a bad release"). Lexical search misses
paraphrases, and vector search can miss exact identifiers. You need both, a principled way to combine them, and
**metrics** to prove the combination is better.

## Learning objectives

1. Implement Okapi BM25 and explain `k1` (term-frequency saturation) and `b` (length normalisation).
2. Implement vector search over normalised embeddings.
3. Fuse result lists with Reciprocal Rank Fusion (and compare with weighted score fusion).
4. Evaluate search offline with recall@k, MRR and nDCG on labelled queries.
5. Expose search as a validated NestJS REST API with e2e tests.

## Architecture

```mermaid
flowchart LR
  C[Client] -->|GET /search?q&mode&k&tag| CTRL[SearchController<br/>Zod validation]
  CTRL --> SVC[SearchService]
  SVC --> BM[Bm25Index]
  SVC --> VI[VectorIndex]
  VI --> EMB{{Embedder<br/>hashing / transformers}}
  BM --> F[reciprocalRankFusion]
  VI --> F
  F --> SVC
  CORPUS[(data/docs.json<br/>25 KB articles)] --> SVC
  EVAL[eval/cli.ts + metrics.ts] --> SVC
  Q[(data/queries.json<br/>20 labelled queries)] --> EVAL
```

## Technology stack

| | |
|---|---|
| NestJS 12 (`@nestjs/core`, `platform-express`) | REST API and dependency injection |
| Zod 4 | Query validation |
| Vitest | Unit + e2e (real HTTP via `app.listen(0)` + `fetch`) |
| tsx | Runs the TypeScript server directly |

## Folder structure

```
06-semantic-search/
├── data/docs.json · data/queries.json
├── src/
│   ├── main.ts · app.module.ts
│   ├── corpus/corpus.ts            # validated corpus loader (CORPUS token)
│   ├── embeddings/                 # copied from project 05 (independence over DRY)
│   ├── search/bm25.ts · vector-index.ts · hybrid.ts · search.service.ts · search.controller.ts
│   └── eval/metrics.ts · cli.ts
└── test/search.unit.test.ts · search.e2e.test.ts   # 14 tests
```

## Environment configuration

| Variable | Default | |
|---|---|---|
| `PORT` | `3006` | |
| `EMBEDDER` | `hashing` | `transformers` after `npm i @huggingface/transformers` |
| `EMBEDDING_DIMENSIONS` | `512` | hashing only |
| `CORPUS_PATH` | `data/docs.json` | your own JSON corpus |

## Installation & running

```bash
npm install
npm test
npm run eval        # compare bm25 / vector / hybrid
npm start           # http://localhost:3006
```

## Example requests and responses

```bash
curl "http://localhost:3006/search?q=lost%20my%202FA%20phone&k=2"
```

```json
{ "query": "lost my 2FA phone", "mode": "hybrid", "took_ms": 3.31,
  "results": [
    { "id": "d06", "title": "Two-factor authentication", "snippet": "Two-factor authentication (2FA) requires ...", "score": 0.0318, "tags": ["auth"] },
    { "id": "d01", "title": "Rolling back a deployment", "snippet": "...", "score": 0.0164, "tags": ["deploy"] } ] }
```

Other endpoints: `GET /search?q=postgres&mode=bm25&tag=db`, `GET /documents/d09`, `GET /health`.
Invalid input (`q` empty, unknown `mode`, `k > 50`) returns 400 with a list of issues.

## Expected evaluation output (hashing embedder)

```
┌──────────┬──────────┬─────────┬─────────┐
│ mode     │ recall@5 │ MRR     │ nDCG@5  │
│ 'bm25'   │ '0.908'  │ '0.867' │ '0.858' │
│ 'vector' │ '0.908'  │ '0.917' │ '0.880' │
│ 'hybrid' │ '0.958'  │ '0.917' │ '0.908' │
└──────────┴──────────┴─────────┴─────────┘
```

Hybrid wins because the two retrievers make *different* mistakes. With `EMBEDDER=transformers`, vector search
improves markedly on paraphrased queries such as "how to undo a bad release".

## Key design decisions

- **Explicit `@Inject(Token)` in constructors.** esbuild (used by tsx and Vitest) doesn't emit decorator metadata, so
  explicit tokens make Nest DI work everywhere without SWC/Babel.
- **RRF over score blending:** BM25 scores are unbounded and cosine scores are in [-1, 1]. Rank-based fusion needs no
  normalisation and is robust. `weightedScoreFusion` is included for comparison.
- **Over-fetch then filter:** fetch `4k` candidates before tag filtering and fusion, so filters don't starve results.
- **Metrics in tests:** the e2e suite asserts that hybrid ≥ max(bm25, vector) on the labelled set, which guards
  against relevance regressions.

## Troubleshooting

| Problem | Fix |
|---|---|
| `Nest can't resolve dependencies of SearchService` | Every constructor parameter needs `@Inject(Token)` (see design note) |
| `EADDRINUSE :3006` | Set `PORT` |
| `Invalid corpus at ...` | Corpus must be an array of `{id, title, body, tags?}` with unique ids |
| Vector results look random | Expected for short, unrelated queries with the hashing embedder; try transformers |

## Exercises

1. Tune BM25: grid-search `k1 ∈ {0.9, 1.2, 1.6, 2.0}` × `b ∈ {0.5, 0.75, 0.9}` on the queries; report the best nDCG@5.
2. Add field boosting: index the title twice (or separately with weight 2) and measure the effect.
3. Add highlighting: return matched query terms wrapped in `<mark>` within the snippet.
4. Add 10 harder queries (paraphrases, typos) and see which mode degrades most.
5. Add a `POST /documents` endpoint that indexes new documents at runtime (validate with Zod).
6. Swap `VectorIndex` for project 07's HNSW index and compare latency on a 10,000-doc synthetic corpus.
