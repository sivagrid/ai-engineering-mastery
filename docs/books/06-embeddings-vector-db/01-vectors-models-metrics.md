# Vector Representations

## Why vectors

Computers compare numbers, not meanings. To search, cluster, deduplicate or recommend text, we map each piece of
text to a point in a high-dimensional space such that **semantic similarity becomes geometric proximity**.

```mermaid
flowchart LR
  T1["'roll back the release'"] --> E[Embedding model]
  T2["'revert the deployment'"] --> E
  T3["'reset my password'"] --> E
  E --> V1((v₁))
  E --> V2((v₂))
  E --> V3((v₃))
  V1 -. close .- V2
  V1 -. far .- V3
```

## Sparse vs dense representations

| | Sparse (bag-of-words, TF-IDF, BM25) | Dense (learned embeddings) |
|---|---|---|
| Dimensions | Vocabulary size (10⁴–10⁶), mostly zeros | Fixed, e.g. 384–3,072, all non-zero |
| Captures | Exact terms, rare identifiers, codes | Meaning, paraphrase, synonymy, cross-lingual similarity |
| Misses | Synonyms ("undo" vs "roll back") | Exact matches on rare tokens ("ERR_4211", SKUs), new jargon |
| Index | Inverted index | ANN index (HNSW, IVF) |
| Interpretability | High (which terms matched) | Low |

Project 05's tests show both failure modes. TF-IDF returns a zero vector for "undo" because the word isn't in the
corpus vocabulary. A semantic model maps "undo the last release" close to "roll back a failed deployment".

**Learned sparse** models (e.g. SPLADE) sit in between: they output sparse vectors over the vocabulary but learn to
expand terms with related words.

## What an embedding is (and isn't)

An embedding model is usually a transformer encoder. It produces one vector per token, then **pools** them (mean
pooling or a special token) into a single vector, and is trained with **contrastive learning**: pull pairs of related
texts together and push unrelated ones apart.

- Embeddings capture the similarity notion of their **training data**. A general model may not know that "SEV1"
  and "P0 incident" mean the same thing in your company.
- Vectors from **different models are incompatible**. Never compare vectors across models or versions, and re-embed
  everything when you switch.
- Embeddings are not encryption. Text can sometimes be partially reconstructed from them, so treat stored vectors with
  the same sensitivity as the source text.

## Dimensions and the geometry of high-dimensional spaces

- More dimensions can encode more distinctions but cost memory (4 bytes × dims per float32 vector) and compute.
- 1M vectors × 1,024 dims × 4 bytes ≈ **4 GB** before index overhead.
- In high dimensions, random vectors are nearly orthogonal, which is why absolute cosine values from different models
  aren't comparable. *Rankings* within one model are what matter.
- **Matryoshka** embeddings are trained so that prefixes of the vector (the first 256 of 1,024 dims) remain useful,
  letting you trade quality for storage at query time.

# Embedding Models

## Choosing a model

| Consideration | Questions |
|---|---|
| Quality on your data | Does it retrieve the right documents for *your* queries? Measure it (chapter "Search Evaluation") |
| Domain and language | Code? Legal? Multilingual? Some models specialise |
| Max input length | 512 tokens vs 8k–32k tokens per input |
| Dimensions and cost | Storage, ANN memory, API price per million tokens |
| Deployment | Hosted API vs self-hosted (data residency, latency, offline) |
| Query/document asymmetry | Some models expect different prefixes or input types for queries and passages |

Families you will meet (check current versions in each provider's docs):

| Provider / family | Type | Notes |
|---|---|---|
| Voyage AI | Hosted API | Recommended in Anthropic's docs for use with Claude; general, code, finance, law and multilingual variants |
| OpenAI `text-embedding-3-*` | Hosted API | Matryoshka-style dimension reduction |
| Cohere Embed | Hosted API | Multilingual, input types for query vs document |
| Google Gemini embeddings | Hosted API | |
| Open source: BGE, E5, GTE, Nomic, Jina, all-MiniLM | Self-hosted | Run via Hugging Face, ONNX (transformers.js) or Ollama |

The **MTEB** leaderboard (Massive Text Embedding Benchmark, https://huggingface.co/spaces/mteb/leaderboard) compares
models across tasks. Treat it as a shortlist; your own evaluation decides.

> **Claude does not provide an embedding endpoint.** RAG systems built with Claude pair it with a separate embedding
> model. Anthropic's documentation discusses embeddings and points to Voyage AI:
> https://platform.claude.com/docs/en/build-with-claude/embeddings

## Running embeddings locally in Node

Project 05's `TransformersEmbedder` uses `@huggingface/transformers` (ONNX runtime on CPU):

```ts
import { pipeline } from "@huggingface/transformers";
const extractor = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2");
const out = await extractor(["undo the last release"], { pooling: "mean", normalize: true });
const vector = out.tolist()[0];   // 384 numbers, unit length
```

This runs offline after the first model download, which is great for development, privacy-sensitive data and tests.

## The offline hashing embedder

For deterministic tests without models, project 05 includes a **feature-hashing** embedder. It hashes words, word
bigrams and character trigrams into a fixed-size vector with a sign hash, then L2-normalises it. It's fast, needs no
training and is identical on every run, but it captures only lexical and sub-word similarity. The search, vector and
RAG projects use it by default so their tests run anywhere. Swap in a real model with `EMBEDDER=transformers`.

## Embedding pipeline best practices

1. **Normalise** vectors (unit length) at write and query time.
2. **Batch** embedding calls (dozens to hundreds of texts per request) and respect rate limits.
3. **Cache** embeddings keyed by `(model, version, hash(text))`. Re-embedding unchanged text is wasted money.
4. **Store the model name and version** with every vector; plan re-embedding migrations.
5. **Embed what you search:** for RAG, embed chunks with a little context (title, section heading) prepended.
6. Use the model's **query vs document** conventions when it has them.

# Similarity Metrics

| Metric | Formula | Range | Use |
|---|---|---|---|
| Dot product | `Σ aᵢbᵢ` | (−∞, ∞) | Fastest; equals cosine for unit vectors |
| Cosine similarity | `a·b / (‖a‖‖b‖)` | [−1, 1] | Default for text embeddings |
| Euclidean (L2) | `√Σ(aᵢ−bᵢ)²` | [0, ∞) | Some models and indexes |
| Inner-product distance | `−a·b` | | pgvector's `<#>` |

For **unit vectors**: `cos(a,b) = a·b` and `‖a − b‖² = 2 − 2·cos(a,b)`. All three metrics then produce the *same
ranking*. Project 05 proves it in a test. So normalise once and use the cheapest operation (dot product).

```ts
export function normalize(a: number[]): Float32Array {
  const n = Math.sqrt(a.reduce((s, x) => s + x * x, 0));
  return Float32Array.from(a, (x) => x / n);
}
```

Use the metric the embedding model was trained with (usually cosine) and configure the index to match. In pgvector,
that is `vector_cosine_ops` with the `<=>` operator.

## Score thresholds are model-specific

"Return only results with cosine > 0.8" is a common anti-pattern: score distributions vary across models, query
lengths and domains. If you need a cut-off, calibrate it on labelled data for your model, or prefer top-k plus a
reranker (Book 05).
