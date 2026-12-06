# The Vector Database Landscape

A **vector database** stores vectors with metadata and provides ANN search, filtering, CRUD, persistence,
replication and access control. Options fall into three groups:

| Category | Examples | When to choose |
|---|---|---|
| Extension to your existing DB | **pgvector** (PostgreSQL), MongoDB Atlas Vector Search, Redis, Elasticsearch/OpenSearch k-NN | You already run it; transactions and joins with business data; moderate scale |
| Purpose-built (self-host or cloud) | Qdrant, Weaviate, Milvus/Zilliz, Chroma, LanceDB | Large scale, advanced filtering, multi-vector, hybrid built in |
| Fully managed serverless | Pinecone, Turbopuffer, managed tiers of the above | Minimal operations; pay per use |

## Decision criteria

1. **Scale and growth:** vectors now and in two years; QPS; latency SLO.
2. **Filtering needs:** multi-tenant isolation, ACL filters, date ranges.
3. **Hybrid search:** a built-in BM25 + vector combination, or do you fuse yourself?
4. **Operations:** backups, upgrades, monitoring, HA. Who carries the pager?
5. **Data gravity and governance:** keeping vectors next to the source data simplifies permissions and deletion (GDPR).
6. **Cost:** RAM is the main driver for HNSW; consider quantization and disk-based indexes.

**Sensible default for TypeScript/NestJS teams already on PostgreSQL:** start with **pgvector**. One database,
transactional consistency, familiar tooling. Move to a dedicated engine when scale, filtering performance or
hybrid features demand it. Keep the `VectorStore` interface (project 07) so the move is an adapter swap.

# pgvector in Practice

## Setup

```bash
docker compose -f 07-vector-databases/docker/docker-compose.yml up -d    # image pgvector/pgvector:pg17
```

```sql
CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE chunks (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL,
  content TEXT NOT NULL,
  embedding vector(1024) NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'
);
CREATE INDEX chunks_hnsw ON chunks USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64);
CREATE INDEX chunks_meta ON chunks USING gin (metadata);
```

## Operators

| Operator | Meaning | Index ops class |
|---|---|---|
| `<=>` | cosine distance | `vector_cosine_ops` |
| `<->` | L2 distance | `vector_l2_ops` |
| `<#>` | negative inner product | `vector_ip_ops` |

## Querying from Node (`pg`)

```ts
const { rows } = await pool.query(
  `SELECT id, content, 1 - (embedding <=> $1::vector) AS score
     FROM chunks
    WHERE metadata @> $2::jsonb
    ORDER BY embedding <=> $1::vector
    LIMIT $3`,
  [`[${queryVector.join(",")}]`, JSON.stringify({ tenant: "acme" }), 10],
);
```

Tune recall per session with `SET hnsw.ef_search = 100;` (the default is 40). For IVFFlat indexes, use
`ivfflat.probes`.

## Hybrid search inside Postgres

Combine the full-text `tsvector` rank with vector distance in one query, or run both and fuse with RRF in
application code (project 06's approach). Keeping both in Postgres means one source of truth and transactional updates.

## Operational tips

- Build HNSW indexes **after** bulk loading. Increase `maintenance_work_mem` for faster builds.
- Use `CREATE INDEX CONCURRENTLY` in production.
- Monitor index size (`pg_relation_size`); HNSW indexes can exceed the table size.
- `halfvec` (16-bit floats) halves storage; binary quantization with rescoring reduces it further.
- Partition or filter by tenant for multi-tenant SaaS, and enforce it with row-level security.

# Search Evaluation

Without labelled data you can't tell whether a change (new embedding model, chunk size, fusion weight) helped.

## Building a test collection

1. Collect 50–200 **real queries** (search logs, support tickets, questions users ask).
2. For each, label **relevant documents** (qrels). Start binary (relevant or not); graded relevance (0–3) gives nDCG more signal.
3. Include hard cases: paraphrases, identifiers, multi-hop questions, queries with no answer.
4. Version the collection with the code.

LLMs can help draft labels (have Claude judge relevance against a rubric), but have humans review a sample.

## Metrics

| Metric | Definition | Answers |
|---|---|---|
| Recall@k | Fraction of relevant docs found in the top k | Did we retrieve what's needed? (critical for RAG) |
| Precision@k | Fraction of the top k that are relevant | How much noise do we pass on? |
| MRR | Mean of 1/rank of the first relevant result | How soon does a good result appear? |
| nDCG@k | Discounted gain normalised by the ideal ranking | Overall ranking quality, with graded relevance |

```ts
export function ndcgAtK(ranked: string[], relevant: string[], k: number): number {
  const rel = new Set(relevant);
  const dcg = ranked.slice(0, k).reduce((s, id, i) => s + (rel.has(id) ? 1 / Math.log2(i + 2) : 0), 0);
  const ideal = Array.from({ length: Math.min(k, relevant.length) }, (_, i) => 1 / Math.log2(i + 2)).reduce((a, b) => a + b, 0);
  return ideal === 0 ? 0 : dcg / ideal;
}
```

For RAG, **recall@k** of the retriever bounds answer quality: the LLM can't cite what wasn't retrieved.

## ANN-specific evaluation

Measure ANN recall against exact search on the same data (project 07's benchmark), and report it with latency
percentiles (p50/p95/p99) and memory. Choose the operating point (`efSearch`) that meets the latency SLO with
acceptable recall.

## Online evaluation

Offline metrics are proxies. In production, track click-through, "no results" rate, reformulation rate,
time-to-success and, for RAG, answer feedback. A/B test retrieval changes when traffic allows.

## Key takeaways

- Sparse and dense representations fail differently; hybrid with RRF is a strong default.
- Normalise vectors; use cosine/dot consistently; never compare vectors across models.
- HNSW's `efSearch` trades recall for latency; measure it against exact search.
- pgvector is the pragmatic default for Postgres teams; keep a `VectorStore` abstraction.
- Build a labelled query set and track recall@k, MRR and nDCG on every change.

# Interview Questions and Answers

**1. Sparse vs dense retrieval — trade-offs?**
Sparse (BM25) excels at exact terms and identifiers and is explainable, but misses synonyms. Dense embeddings capture
meaning and paraphrase but can miss rare exact tokens and need a model. Hybrid combines their strengths.

**2. Why normalise embeddings?**
For unit vectors, cosine similarity equals the dot product and L2 distance is a monotonic function of cosine, so you
can use the fastest operation and get consistent rankings across metrics and indexes.

**3. Explain HNSW and its key parameters.**
A layered proximity graph: sparse upper layers for long hops, a dense bottom layer with every node. Search descends
greedily, then beam-searches layer 0. `M` sets graph degree (recall versus memory), `efConstruction` sets build quality,
and `efSearch` sets the query-time recall/latency trade-off.

**4. How does RRF work and why is it popular?**
It sums `1/(k + rank)` across result lists. It uses only ranks, so it combines incomparable score scales without
normalisation, and it is robust with a single parameter.

**5. A user filters by tenant and gets only 3 of 10 results. Why?**
Post-filtering after ANN search: the top candidates mostly belonged to other tenants. Fix it with filter-aware search,
a larger `ef`/candidate pool, per-tenant partitions or indexes, or pre-filtering with exact search for small tenants.

**6. pgvector or a dedicated vector DB?**
pgvector when you're on Postgres, at moderate scale, wanting transactions and joins with business data and one
system to operate. Dedicated engines when scale, advanced filtering, built-in hybrid or multi-vector features, or
operational isolation require it.

**7. How do you evaluate an embedding model for your domain?**
Build a labelled set of real queries with relevant documents. Measure recall@k, MRR and nDCG for each candidate, and
weigh dimensions, cost, latency and deployment constraints. Don't rely on public leaderboards alone.

**8. Why can't you mix vectors from two embedding models?**
Each model defines its own vector space. Coordinates aren't aligned, so distances across models are meaningless.
Switching models requires re-embedding the corpus.

**9. How much memory do 5M 768-d float32 vectors need?**
5M × 768 × 4 bytes ≈ 15.4 GB, plus HNSW graph overhead (often 10–30%+). Quantization (int8 ≈ 4×, binary ≈ 32×)
reduces this, usually with rescoring.

**10. What is a cross-encoder reranker and when do you use it?**
A model that scores (query, document) pairs jointly. It's more accurate than bi-encoder similarity but too slow for a
full corpus, so use it to reorder the top 20–100 candidates from first-stage retrieval.

# Exercises and Solutions

## Exercise 1 — Tune BM25
Grid-search `k1` and `b` in project 06 and report the best nDCG@5.
**Solution sketch:** parameterise `Bm25Index` via the constructor, loop over values, rebuild the index for each pair,
run `evaluate`, and print a table. Expect small differences on short documents; `b` matters more when document
lengths vary.

## Exercise 2 — Add a reranking stage
After hybrid retrieval, rerank the top 20 with a scoring function. Offline: count query terms that appear in the title.
With Claude: ask for a relevance score from 0 to 3 per candidate with structured output.
**Expected:** MRR improves when the reranker uses signals the retrievers lack.

## Exercise 3 — HNSW heuristic
Implement the neighbour-selection heuristic in project 07 and compare recall at `efSearch=50`.
**Solution sketch:** when choosing neighbours from candidates (sorted by distance to the new node), accept a candidate
only if its distance to the new node is smaller than its distance to every neighbour already accepted. This keeps
diverse directions, improves graph navigability and typically adds several recall points.

## Exercise 4 — Quantization
Add int8 scalar quantization to `FlatIndex`: compute per-dimension min/max, map to 0–255, and compare recall@10
against float32 search. Then rescore the top 50 with full vectors and compare again.

## Exercise 5 — pgvector hybrid
Add a `tsvector` column to the pgvector table, query full-text and vector results separately, fuse them with RRF in
TypeScript, and compare against project 06.

## Exercise 6 — Domain evaluation set
Write 30 queries for your own company's documentation, label them, and compare the hashing and transformers embedders
plus BM25 and hybrid. Write a one-page recommendation.

# References

Last verified 2026-12-06.

- Robertson & Zaragoza (2009), *The Probabilistic Relevance Framework: BM25 and Beyond*.
- Cormack, Clarke, Buettcher (2009), *Reciprocal Rank Fusion outperforms Condorcet and individual rank learning methods*. SIGIR.
- Malkov & Yashunin (2016), *Efficient and robust approximate nearest neighbor search using HNSW graphs*. arXiv:1603.09320.
- Jégou, Douze, Schmid (2011), *Product Quantization for Nearest Neighbor Search*. IEEE TPAMI.
- Reimers & Gurevych (2019), *Sentence-BERT*. arXiv:1908.10084.
- Kusupati et al. (2022), *Matryoshka Representation Learning*. arXiv:2205.13147.

| Resource | URL |
|---|---|
| pgvector | https://github.com/pgvector/pgvector |
| MTEB leaderboard | https://huggingface.co/spaces/mteb/leaderboard |
| Transformers.js | https://huggingface.co/docs/transformers.js |
| Anthropic — Embeddings guide | https://platform.claude.com/docs/en/build-with-claude/embeddings |
| Voyage AI docs | https://docs.voyageai.com/ |
| Qdrant docs | https://qdrant.tech/documentation/ |
| Weaviate docs | https://weaviate.io/developers/weaviate |
| Elasticsearch BM25 / similarity | https://www.elastic.co/docs/reference/elasticsearch/index-settings/similarity |
| ann-benchmarks | https://ann-benchmarks.com/ |
