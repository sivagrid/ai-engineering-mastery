import type { Embedder } from "../embeddings/embedders.js";
import { terms } from "../embeddings/text.js";
import { embeddingText, type Chunk } from "../ingestion/chunking.js";
import { Bm25Index } from "./bm25.js";
import { FlatIndex } from "./flat-store.js";
import { reciprocalRankFusion } from "./hybrid.js";

export interface RetrievedChunk {
  chunk: Chunk;
  score: number;
  bm25Rank?: number;
  vectorRank?: number;
}

export interface RetrieveOptions {
  k: number;
  candidates?: number;
  rerank?: boolean;
}

/**
 * Two-stage retrieval:
 *   1. Recall: BM25 top-N and vector top-N, fused with RRF.
 *   2. Precision: rerank the fused candidates and keep the top k.
 * The offline reranker scores query-term coverage in the chunk + section heading (a cheap stand-in for a cross-encoder;
 * swap in a cross-encoder or an LLM relevance scorer in production).
 */
export class HybridRetriever {
  private bm25 = new Bm25Index();
  private vectors: FlatIndex;
  private chunks = new Map<string, Chunk>();

  constructor(private readonly embedder: Embedder) {
    this.vectors = new FlatIndex(embedder.dimensions);
  }

  async index(chunks: Chunk[]): Promise<void> {
    this.bm25 = new Bm25Index();
    this.vectors = new FlatIndex(this.embedder.dimensions);
    this.chunks = new Map(chunks.map((c) => [c.id, c]));
    const texts = chunks.map(embeddingText);
    texts.forEach((t, i) => this.bm25.add(chunks[i]!.id, t));
    const vectors = await this.embedder.embed(texts);
    await this.vectors.upsert(chunks.map((c, i) => ({ id: c.id, vector: vectors[i]!, metadata: { docId: c.docId } })));
  }

  get size(): number {
    return this.chunks.size;
  }

  async retrieve(query: string, { k, candidates = 20, rerank = true }: RetrieveOptions): Promise<RetrievedChunk[]> {
    if (!this.chunks.size) return [];
    const lexical = this.bm25.search(query, candidates);
    const [qv] = await this.embedder.embed([query]);
    const semantic = (await this.vectors.query(qv!, candidates)).map((r) => ({ id: r.id, score: r.score }));
    const fused = reciprocalRankFusion([lexical, semantic]).slice(0, candidates);
    const bmRank = new Map(lexical.map((d, i) => [d.id, i + 1]));
    const vecRank = new Map(semantic.map((d, i) => [d.id, i + 1]));
    let results = fused.map((f) => ({
      chunk: this.chunks.get(f.id)!,
      score: f.score,
      ...(bmRank.has(f.id) ? { bm25Rank: bmRank.get(f.id)! } : {}),
      ...(vecRank.has(f.id) ? { vectorRank: vecRank.get(f.id)! } : {}),
    }));
    if (rerank) results = this.rerank(query, results);
    return results.slice(0, k);
  }

  private rerank(query: string, results: RetrievedChunk[]): RetrievedChunk[] {
    const q = new Set(terms(query));
    if (!q.size) return results;
    return results
      .map((r) => {
        const body = new Set(terms(r.chunk.text));
        const heading = new Set(terms(r.chunk.section));
        let coverage = 0;
        for (const t of q) coverage += (body.has(t) ? 1 : 0) + (heading.has(t) ? 0.5 : 0);
        // blend: fused retrieval score keeps semantic signal, coverage adds precise lexical evidence
        return { ...r, score: r.score * 10 + coverage / q.size };
      })
      .sort((a, b) => b.score - a.score);
  }
}
