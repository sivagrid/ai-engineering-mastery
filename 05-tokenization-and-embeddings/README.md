# 05 · Tokenization and Embeddings

> Companion to **Book 02** (Tokenization chapter) and **Book 06** (Vector Representations, Embedding Models, Similarity).

## Problem statement

Every LLM and search system starts by turning text into numbers. If you don't understand tokens and vectors, you
can't reason about cost, context limits, or why semantic search finds (or misses) a document. This project builds
the pieces from scratch: a BPE tokenizer, sparse TF-IDF vectors, a dense feature-hashing embedder, similarity
metrics and exact nearest-neighbour search. It can also run a real local transformer embedding model.

## Learning objectives

1. Train a BPE tokenizer and explain how it splits unseen words into known sub-words.
2. Build TF-IDF vectors and see why lexical search can't match synonyms.
3. Build a deterministic hashing embedder (the offline embedder reused by later projects) and understand its limits.
4. Use cosine, dot product and Euclidean distance correctly, and know why normalised vectors make them equivalent.
5. Compare lexical, hashing and (optionally) transformer embeddings on the same queries.

## Architecture

```mermaid
flowchart LR
  TXT[text] --> PRE[preTokenize] --> BPE[BPE encode<br/>learned merges] --> IDS[token ids]
  TXT --> TF[TF-IDF<br/>sparse, lexical]
  TXT --> EMB{{Embedder interface}}
  EMB --> HASH[HashingEmbedder<br/>words + bigrams + char trigrams<br/>offline, deterministic]
  EMB --> TR[TransformersEmbedder<br/>all-MiniLM-L6-v2, optional]
  TF --> SIM[cosine / dot / euclidean]
  HASH --> SIM
  TR --> SIM
  SIM --> TOPK[exact topK]
```

## Technology stack

TypeScript (strict), Vitest, tsx. Optional: `@huggingface/transformers` (ONNX runtime, CPU) for real semantic embeddings.

## Folder structure

```
05-tokenization-and-embeddings/
├── data/corpus.txt          # BPE training text
├── data/sentences.json      # 9 sentences in 3 topics for similarity experiments
├── src/bpe.ts               # trainBpe, encode, decode, Vocabulary
├── src/tfidf.ts             # TfidfVectorizer
├── src/embedders.ts         # Embedder interface, HashingEmbedder, TransformersEmbedder, createEmbedder
├── src/similarity.ts        # dot, cosine, euclidean, normalize, topK
├── src/demos/               # bpe, similarity, transformers
└── test/                    # 14 tests
```

## Environment configuration

| Variable | Default | Meaning |
|---|---|---|
| `EMBEDDER` | `hashing` | `hashing` or `transformers` |
| `EMBEDDING_DIMENSIONS` | `512` | Hashing embedder size |
| `TRANSFORMERS_MODEL` | `Xenova/all-MiniLM-L6-v2` | Hugging Face model id (ONNX) |

## Installation & running

```bash
npm install
npm test
npm run demo:bpe
npm run demo:similarity
# optional real semantic embeddings (downloads ~25 MB once):
npm i @huggingface/transformers
npm run demo:transformers
EMBEDDER=transformers npm run demo:similarity     # PowerShell: $env:EMBEDDER="transformers"; npm run demo:similarity
```

## Example output

```
merges=200 vocab=165
  tokens (8): re | deploying</w> | the</w> | te | s | te | d</w> | deployment</w>
  decoded: redeploying the tested deployment

Query: "speed up slow SQL"
  embedder top-3:
    0.18 The Postgres query is slow; add an index on created_at
    0.08 Steps to revert the latest production release
  tf-idf top-1: 0.42 The Postgres query is slow; add an index on created_at

Query: "undo the last release"
  tf-idf top-1: 0.47 Steps to revert the latest production release     <- matched only via the word "release"
```

With `EMBEDDER=transformers`, "undo the last release" also ranks "How do I roll back a failed deployment" highly,
despite sharing no words. That's what trained semantic embeddings add.

## Key design decisions

- **Character-level BPE with `</w>`** is easier to read than byte-level BPE. The merge algorithm is identical.
- **Feature hashing as the default embedder:** deterministic and free, so every later project's tests run offline.
  The trade-off (no true semantics) is stated wherever it's used.
- **`Embedder` interface:** search, vector DB and RAG projects depend on the interface, so swapping in a real model is
  configuration, not code.
- **Optional transformers dependency** isn't installed by default, to keep `npm install` small. It's loaded with a
  dynamic import and a clear error message.

## Troubleshooting

| Problem | Fix |
|---|---|
| `TransformersEmbedder needs the optional package` | `npm i @huggingface/transformers` in this folder |
| Model download fails | Check network/proxy; the model is cached after the first success |
| Similarity scores look low with hashing | Expected: hashing spreads signal across many buckets. Compare *rankings*, not absolute scores |
| `dimension mismatch` | Don't mix vectors from different embedders or dimension settings |

## Exercises

1. Make BPE byte-level: start from UTF-8 bytes and verify that emoji and non-Latin text round-trip.
2. Add a `maxVocab` option and plot (as a CSV) average tokens per word against vocabulary size.
3. Add BM25 weighting to `TfidfVectorizer` (saturation `k1`, length normalisation `b`). Project 06 has a reference.
4. Measure hashing-embedder collisions: for dimensions 64…4096, count distinct features that share buckets.
5. With transformers installed, build a 9×9 similarity heat-map for both embedders and explain the differences.
