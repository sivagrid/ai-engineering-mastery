import type { Embedder } from "../embeddings/embedders.js";
import { dot } from "../embeddings/similarity.js";
import type { ScoredDoc } from "./bm25.js";

/** Exact vector search over normalised embeddings (dot product == cosine). Project 07 replaces this with ANN indexes. */
export class VectorIndex {
  private ids: string[] = [];
  private vectors: Float32Array[] = [];

  constructor(private readonly embedder: Embedder) {}

  async addAll(items: { id: string; text: string }[]): Promise<void> {
    const vectors = await this.embedder.embed(items.map((i) => i.text));
    items.forEach((item, i) => {
      this.ids.push(item.id);
      this.vectors.push(vectors[i]!);
    });
  }

  async search(query: string, k = 10, minScore = 0): Promise<ScoredDoc[]> {
    const [q] = await this.embedder.embed([query]);
    return this.vectors
      .map((v, i) => ({ id: this.ids[i]!, score: dot(q!, v) }))
      .filter((s) => s.score > minScore)
      .sort((a, b) => b.score - a.score)
      .slice(0, k);
  }
}
