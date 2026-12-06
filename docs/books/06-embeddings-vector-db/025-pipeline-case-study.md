# Building an Embedding Pipeline End to End

This chapter assembles the pieces into production-shaped TypeScript: ingest documents, embed them efficiently,
store them in a vector database, and keep everything consistent as documents and models change.

## Architecture

```mermaid
flowchart LR
  SRC[Sources<br/>Markdown · PDFs · tickets] --> ING[Ingestion worker]
  ING --> HASH{Content hash<br/>changed?}
  HASH -- no --> SKIP[Skip]
  HASH -- yes --> CH[Chunk]
  CH --> CACHE{Embedding cache<br/>model+hash}
  CACHE -- hit --> UP
  CACHE -- miss --> EMB[Embed in batches<br/>retry + rate limit]
  EMB --> UP[Upsert chunks + vectors<br/>VectorStore]
  UP --> DB[(pgvector)]
  DEL[Deleted sources] --> RM[Delete chunks by document_id]
  RM --> DB
```

## Step 1 — Model the data

```ts
export interface ChunkRecord {
  id: string;              // `${documentId}#${chunkIndex}`
  documentId: string;
  content: string;
  contentHash: string;     // sha256 of content — drives idempotency and caching
  embeddingModel: string;  // e.g. "voyage-x" or "hashing-512"; never mix models in one index
  metadata: { title: string; source: string; tenant: string; updatedAt: string };
}
```

Store the model name with every vector. When you change models, write to a **new** index or table, backfill it, then
switch reads. That avoids mixing incompatible vectors.

## Step 2 — Batch, cache and retry embeddings

```ts
import { createHash } from "node:crypto";

export class CachedEmbedder implements Embedder {
  readonly name: string;
  readonly dimensions: number;
  constructor(private readonly inner: Embedder, private readonly cache: Map<string, Float32Array>, private readonly batchSize = 64) {
    this.name = inner.name;
    this.dimensions = inner.dimensions;
  }
  private key(text: string) {
    return `${this.inner.name}:${createHash("sha256").update(text).digest("hex")}`;
  }
  async embed(texts: string[]): Promise<Float32Array[]> {
    const out: (Float32Array | undefined)[] = texts.map((t) => this.cache.get(this.key(t)));
    const missing = texts.map((t, i) => ({ t, i })).filter(({ i }) => !out[i]);
    for (let s = 0; s < missing.length; s += this.batchSize) {
      const batch = missing.slice(s, s + this.batchSize);
      const vectors = await withRetry(() => this.inner.embed(batch.map((b) => b.t)));
      batch.forEach(({ t, i }, j) => { out[i] = vectors[j]!; this.cache.set(this.key(t), vectors[j]!); });
    }
    return out as Float32Array[];
  }
}

async function withRetry<T>(fn: () => Promise<T>, attempts = 4): Promise<T> {
  for (let a = 1; ; a++) {
    try { return await fn(); }
    catch (e) {
      if (a >= attempts) throw e;
      await new Promise((r) => setTimeout(r, 2 ** a * 250 + Math.random() * 250)); // exponential backoff + jitter
    }
  }
}
```

In production, the cache is a table (`embedding_cache(model, content_hash, vector)`) or Redis. It saves money on
re-ingestion runs, where most content is unchanged.

## Step 3 — Idempotent upserts

Use deterministic chunk ids (`documentId#index`) and upsert. Re-running the pipeline never duplicates data. When a
document shrinks from 10 chunks to 7, delete chunks with index ≥ 7, or delete by `documentId` and re-insert inside a
transaction.

```ts
await store.delete(oldChunkIds.filter((id) => !newChunkIds.has(id)));
await store.upsert(newChunks.map((c, i) => ({ id: c.id, vector: vectors[i]!, metadata: { documentId: c.documentId, tenant: c.metadata.tenant } })));
```

## Step 4 — Deletion and the right to be forgotten

Vectors derived from personal data are personal data. Support deletion by `documentId` and by user/tenant, and make
sure caches and backups follow your retention policy.

## Step 5 — Observability

Track the number of documents and chunks processed, embedding latency and errors, cache hit rate, index size and
query latency percentiles. Alert on a sudden drop in indexed documents. That usually means a broken source connector,
not a quiet week.

## Step 6 — Re-embedding migrations

```mermaid
sequenceDiagram
  participant Old as Index v1 (model A)
  participant New as Index v2 (model B)
  participant App
  App->>Old: reads (live)
  Note over New: backfill: embed all chunks with model B
  App->>Old: writes
  App->>New: dual-write new/updated chunks
  Note over App,New: evaluate v2 on labelled queries
  App->>New: switch reads (feature flag)
  Note over Old: keep for rollback, then drop
```

# Case Study: Search for an Engineering Knowledge Base

**Context.** A 300-engineer company has 40,000 Markdown runbooks, ADRs and postmortems. Engineers complain that
search finds nothing for natural-language questions, and that vector-search prototypes miss exact error codes.

**Requirements.** p95 latency under 300 ms, tenant (team) permission filtering, daily incremental updates, citations
for a later RAG assistant, and cost under a modest monthly budget.

**Design decisions.**

| Decision | Choice | Why |
|---|---|---|
| Retrieval | Hybrid: Postgres full-text + pgvector, fused with RRF | Error codes need lexical; questions need semantic |
| Store | pgvector on the existing Postgres | 40k docs × ~8 chunks = 320k vectors, well within HNSW comfort; transactional with permissions table |
| Embeddings | Hosted embedding model (1,024 dims), cached by content hash | Quality on English technical text; cache makes daily runs cheap |
| Chunking | Structure-aware: split on headings, 300–600 tokens, title + heading path prepended | Runbooks are naturally sectioned |
| Permissions | `metadata.team` filter + row-level security | Enforced in the database, not just the app |
| Evaluation | 120 labelled queries from Slack questions | Measured before and after each change |

**Results (illustrative of typical outcomes).** Recall@10 rose from BM25-only to hybrid, and a cross-encoder reranker
on the top 50 improved MRR further. Most remaining failures came from outdated documents, which was a content-quality
problem rather than a retrieval problem. They added an "owner" and "last reviewed" field and boosted fresh documents.

**Lessons.**

1. Measure first. The labelled query set settled every debate.
2. Hybrid beat any single retriever.
3. Metadata (freshness, ownership, permissions) mattered as much as embeddings.
4. Keep the `VectorStore` abstraction: they later moved large tenants to a dedicated engine without rewriting search code.

Capstone C1 (Engineering Knowledge Assistant) implements a version of this design end to end.
