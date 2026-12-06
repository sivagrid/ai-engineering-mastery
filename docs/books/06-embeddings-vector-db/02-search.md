# Lexical Search

## Inverted indexes

A lexical engine tokenises documents and builds an **inverted index**: term → list of (document, positions). A query
looks up its terms' postings lists and scores the documents in them. Elasticsearch, OpenSearch, Solr, Postgres
full-text search and SQLite FTS all work this way.

## TF-IDF

- **Term frequency (TF):** more occurrences in a document mean more relevance.
- **Inverse document frequency (IDF):** rare terms are more informative. `idf(t) = log(N / df(t))`.

## BM25

BM25 is the default ranking function of most lexical engines:

```
score(q, d) = Σ_{t∈q}  IDF(t) · tf(t,d)·(k1+1) / ( tf(t,d) + k1·(1 − b + b·|d|/avgdl) )
```

- `k1` (≈1.2–2.0): **term-frequency saturation**. The 10th occurrence adds much less than the 2nd.
- `b` (≈0.75): **length normalisation**. Long documents don't win just by containing more words.

```ts
search(query: string, k = 10): ScoredDoc[] {
  const q = [...new Set(terms(query))];
  return this.docs.map((d) => {
    let score = 0;
    for (const t of q) {
      const f = d.tf.get(t);
      if (!f) continue;
      score += (this.idf(t) * f * (this.k1 + 1)) / (f + this.k1 * (1 - this.b + (this.b * d.length) / this.avgdl));
    }
    return { id: d.id, score };
  }).filter((s) => s.score > 0).sort((a, b) => b.score - a.score).slice(0, k);
}
```

Project 06 tests saturation ("repeating a word has diminishing returns") and that rare terms have a higher IDF.

## Text analysis matters

Lexical quality depends on the analysis pipeline: lower-casing, stop words, stemming or lemmatisation ("deploying" →
"deploy"), synonyms, and n-grams for partial matches. For code search, keep identifiers intact and split camelCase.

## Strengths

- Exact identifiers, error codes, product SKUs, names, rare jargon.
- Explainable: you can show *why* a document matched.
- Mature, cheap, no model to host.

# Semantic Search

Semantic (dense) search embeds the query and finds the nearest document vectors:

```mermaid
flowchart LR
  subgraph Indexing[Indexing - offline]
    D[Documents] --> C[Chunk] --> E1[Embed] --> I[(Vector index)]
  end
  subgraph Query[Query - online]
    Q[Query] --> E2[Embed] --> S[k-NN search] --> R[Ranked results]
  end
  I --> S
```

Project 06's `VectorIndex` does exact search with dot products over normalised vectors; project 07 replaces it with
approximate indexes for scale.

## Where semantic search shines and fails

| Shines | Fails |
|---|---|
| Paraphrases and natural-language questions | Exact IDs, codes, rare names |
| Cross-lingual queries (with multilingual models) | Negation ("not urgent") and precise constraints |
| Typos and morphological variants | Very short or ambiguous queries |
| Concept-level similarity | Out-of-domain jargon the model never saw |

## Practical tips

- Embed **titles plus content**; short titles alone carry little signal.
- Keep chunks focused on one topic (Book 05's Chunking chapter).
- Combine with metadata filters (tenant, language, date, permissions).
- Use **query rewriting** for conversational inputs ("what about for staging?" needs the previous turn's context).

# Hybrid Search

Lexical and semantic retrievers make different mistakes, so combining them usually beats either alone.

## Reciprocal Rank Fusion (RRF)

```
RRF(d) = Σ_lists  w_i / (k + rank_i(d))         (k ≈ 60)
```

RRF uses ranks only, so it needs no score normalisation between BM25 (unbounded) and cosine ([-1, 1]).

```ts
export function reciprocalRankFusion(lists: ScoredDoc[][], k = 60, weights?: number[]): ScoredDoc[] {
  const scores = new Map<string, number>();
  lists.forEach((list, li) => list.forEach((doc, rank) =>
    scores.set(doc.id, (scores.get(doc.id) ?? 0) + (weights?.[li] ?? 1) / (k + rank + 1))));
  return [...scores].map(([id, score]) => ({ id, score })).sort((a, b) => b.score - a.score);
}
```

## Weighted score fusion

Normalise each list's scores (e.g. min-max) and take a weighted sum. It is more tunable, but sensitive to score
distributions that change from query to query.

## Results from project 06

| Mode | recall@5 | MRR | nDCG@5 |
|---|---|---|---|
| BM25 | 0.908 | 0.867 | 0.858 |
| Vector (hashing embedder) | 0.908 | 0.917 | 0.880 |
| **Hybrid (RRF)** | **0.958** | **0.917** | **0.908** |

With a real semantic model the vector column improves, and hybrid typically still wins.

## The full retrieval stack

```mermaid
flowchart LR
  Q[Query] --> RW[Query rewriting<br/>optional]
  RW --> L[BM25 top-50]
  RW --> V[Vector top-50]
  L --> F[RRF fusion]
  V --> F
  F --> RR[Reranker top-50 → top-5<br/>cross-encoder or LLM]
  RR --> OUT[Results / RAG context]
```

**Reranking** with a cross-encoder (which reads query and document together) is the highest-leverage quality
improvement after hybrid retrieval. Book 05 covers it.

# Approximate Nearest Neighbour Indexes

Exact k-NN costs `O(n·d)` per query. At 10M vectors × 1,024 dims, that's ~10 billion multiply-adds per query. ANN
indexes search a small fraction of the data with a small, measurable loss in recall.

## HNSW (Hierarchical Navigable Small World)

A multi-layer proximity graph. Every vector is on layer 0, and exponentially fewer appear on higher layers, which act
as express lanes. Search greedily descends the upper layers, then runs a best-first **beam search** of width `efSearch`
on layer 0.

| Parameter | Effect |
|---|---|
| `M` | Neighbours per node: higher means better recall, more memory, slower build |
| `efConstruction` | Build-time beam: higher means a better graph and a slower build |
| `efSearch` | Query-time beam: the main **recall ↔ latency** knob, tunable per query |

Project 07's from-scratch implementation (~250 lines) produces this on 5,000 clustered 64-d vectors:

| Index | efSearch | recall@10 | ms/query |
|---|---|---|---|
| flat (exact) | – | 1.000 | 10.35 |
| HNSW | 10 | 0.735 | 0.44 |
| HNSW | 50 | 0.894 | 0.98 |
| HNSW | 200 | 0.935 | 2.17 |

Strengths: excellent recall/latency and incremental inserts. Weaknesses: memory-heavy (graph plus full vectors in
RAM), expensive deletes (tombstones), and slow builds at very large scale.

## IVF (inverted file)

Cluster vectors with k-means into `nlist` cells. At query time, search only the `nprobe` closest cells. Builds are
cheaper and memory is lower than HNSW. Recall depends on `nprobe`, and it needs training data for the clusters.

## Quantization

| Technique | Idea | Savings |
|---|---|---|
| Scalar (int8) | Each float32 → 1 byte | 4× |
| Binary | Each dimension → 1 bit; Hamming distance | 32× |
| Product quantization (PQ) | Split the vector into sub-vectors; store codebook ids | 10–60× |

Quantized search is often followed by **rescoring** the top candidates with full-precision vectors.

## Filtered search

"Nearest vectors **where tenant = acme**" is harder than it looks:

- **Post-filtering** (search, then drop non-matching results) can return fewer than k results when the filter is selective.
- **Pre-filtering** (filter, then exact search) is accurate but slow for broad filters.
- Production engines use **filter-aware graph traversal**, per-tenant partitions or payload indexes.

Project 07's HNSW widens the beam when a filter is present, a simple mitigation you can measure.

## Choosing an index

| Corpus size | Suggestion |
|---|---|
| < 100k vectors | Exact search is often fine (and perfectly accurate) |
| 100k – 10M | HNSW (pgvector, Qdrant, Weaviate, etc.) |
| > 10M or memory-bound | IVF + PQ, DiskANN-style disk indexes, or a managed service |
