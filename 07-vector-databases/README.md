# 07 · Vector Databases — Flat, HNSW from Scratch, and pgvector

> Companion to **Book 06**, chapters ANN Indexes, Vector DB Landscape and pgvector.

## Problem statement

Exact nearest-neighbour search compares the query with every vector, which becomes too slow at millions of
embeddings. Vector databases use **approximate** indexes that trade a little recall for orders-of-magnitude speed.
To choose and tune one, you need to understand how those indexes work and how to *measure* the trade-off. This
project defines a `VectorStore` interface, implements it three ways, and benchmarks recall against latency.

## Learning objectives

1. Design a storage-agnostic `VectorStore` interface (upsert, query with filters, delete, count) and contract-test it.
2. Implement HNSW (hierarchical navigable small world graphs) from scratch and explain `M`, `efConstruction` and `efSearch`.
3. Measure recall@k of an ANN index against exact search, and plot recall against latency.
4. Use PostgreSQL + pgvector with an HNSW index, cosine distance and JSONB metadata filters.
5. Understand filtered-search pitfalls (post-filtering can starve results).

## Architecture

```mermaid
flowchart TB
  APP[RAG / search code] --> IF{{VectorStore interface}}
  IF --> FLAT[FlatIndex<br/>exact · O n·d]
  IF --> HNSW[HnswIndex<br/>multi-layer graph · in-memory]
  IF --> PG[PgVectorStore<br/>Postgres + pgvector HNSW]
  PG --> DB[(docker: pgvector/pgvector:pg17<br/>port 5433)]
  BENCH[bench/benchmark.ts] --> FLAT
  BENCH --> HNSW
  TEST[contract tests] --> FLAT & HNSW & PG
```

### How HNSW searches

```mermaid
flowchart LR
  L3[Layer 3: 2 nodes] -->|greedy hop| L2[Layer 2: 14 nodes] -->|greedy hop| L1[Layer 1: ~290 nodes] -->|beam search ef| L0[Layer 0: all 5000 nodes]
```

## Technology stack

TypeScript (strict), `pg` 8.x, pgvector (Docker image `pgvector/pgvector:pg17`), Vitest, tsx.

## Folder structure

```
07-vector-databases/
├── docker/docker-compose.yml     # Postgres 17 + pgvector on localhost:5433
├── src/types.ts                  # VectorStore, VectorRecord, Filter, helpers
├── src/stores/flat.ts · hnsw.ts · pgvector.ts
├── src/bench/data.ts · benchmark.ts · pgvector-demo.ts
└── test/stores.test.ts           # contract tests ×2 (+×1 with DATABASE_URL), HNSW quality tests
```

## Environment configuration

`DATABASE_URL` is needed only for pgvector. The default in `.env.example` points to the local Docker container:
`postgres://postgres:postgres@localhost:5433/vectors` (throwaway local credentials).

## Installation & running

```bash
npm install
npm test                 # 11 tests; 4 pgvector integration tests skip unless DATABASE_URL is set
npm run bench            # HNSW vs flat at N=5000 (pass a number for a different N: npm run bench -- 20000)

# pgvector (requires Docker)
npm run db:up
npm run demo:pg
DATABASE_URL=postgres://postgres:postgres@localhost:5433/vectors npm test   # runs integration tests too
npm run db:down
```

> **Verification status:** flat and HNSW stores and the benchmark were executed in the authoring environment. Docker
> was not available there, so the pgvector adapter is unit-tested for SQL safety and typechecks, but its integration
> tests haven't run yet. Run them locally with the commands above.

## Expected benchmark output

```
N=5000 dims=64 queries=100 k=10
HNSW build: 4.44 s  graph: {"nodes":5000,"maxLevel":3,"levels":{"0":4695,"1":289,"2":14,"3":2}}
│ 'flat (exact)' │ '-'   │ '1.000' │ '10.353' │
│ 'hnsw'         │ '10'  │ '0.735' │ '0.435'  │
│ 'hnsw'         │ '50'  │ '0.894' │ '0.983'  │
│ 'hnsw'         │ '200' │ '0.935' │ '2.165'  │
```

Read it as: with `efSearch=50`, queries are about 10× faster than exact search at 89% recall@10. Production libraries
(hnswlib, pgvector, Qdrant) reach ≥ 0.95 at similar speed because they use a smarter neighbour-selection heuristic
(exercise 1).

## Example: pgvector SQL generated

```sql
CREATE TABLE IF NOT EXISTS embeddings (id TEXT PRIMARY KEY, embedding vector(64) NOT NULL, metadata JSONB NOT NULL DEFAULT '{}');
CREATE INDEX IF NOT EXISTS embeddings_hnsw ON embeddings USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64);
SET hnsw.ef_search = 40;
SELECT id, 1 - (embedding <=> $1::vector) AS score, metadata FROM embeddings
WHERE metadata @> $2::jsonb ORDER BY embedding <=> $1::vector LIMIT $3;
```

## Key design decisions

- **Contract tests** run the same behavioural suite against every store, so a new backend (Qdrant, Pinecone) only
  needs to pass it.
- **Cosine via normalised vectors:** stores normalise on write and query, so dot product equals cosine and HNSW
  distance is `1 − dot`.
- **Soft deletes in HNSW:** removing graph nodes breaks connectivity. Tombstones keep routing intact, as real
  libraries do until compaction.
- **Filter widening:** HNSW multiplies the beam by 4 when a filter is present, to reduce post-filter starvation. Real
  systems use filter-aware traversal or partitioned indexes.
- **SQL safety:** table names can't be bound parameters, so they're validated against a strict identifier regex.
  All values use `$n` parameters.

## Troubleshooting

| Problem | Fix |
|---|---|
| `ECONNREFUSED 5433` | `npm run db:up`; wait for the healthcheck; check `docker ps` |
| `type "vector" does not exist` | The extension isn't installed: use the `pgvector/pgvector` image (it is created by `init()`) |
| Low recall | Raise `efSearch` (query time) or `M`/`efConstruction` (build time) |
| Slow HNSW build | Lower `efConstruction`; builds are single-threaded here |
| Filtered queries return < k | Filter too selective for post-filtering; raise `efSearch` or pre-partition by tenant |

## Exercises

1. Implement the HNSW **neighbour-selection heuristic** (keep a candidate only if it is closer to the new node than to
   any already-selected neighbour) and compare recall at `efSearch=50`.
2. Add **scalar quantization** (store int8 instead of float32) to `FlatIndex`; measure memory and recall.
3. Implement an **IVF index** (k-means coarse quantizer from project 01 + inverted lists, probe `nprobe` lists) and add it to the benchmark.
4. Add `save()`/`load()` to `HnswIndex` (JSON or binary) and measure load time against rebuild time.
5. With Docker, compare pgvector `ef_search` 10/40/100 against the in-memory HNSW on the same data.
6. Write a `QdrantStore` adapter (Docker image `qdrant/qdrant`) and make it pass the contract tests.
