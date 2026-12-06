import { dot, matches, toUnit, type Filter, type Metadata, type QueryResult, type VectorRecord, type VectorStore } from "./vector-types.js";

/**
 * Exact (brute-force) search: O(n·d) per query, 100% recall.
 * The right choice up to ~100k vectors for many apps, and the ground truth for measuring ANN recall.
 */
export class FlatIndex implements VectorStore {
  readonly name = "flat";
  private readonly items = new Map<string, { vector: Float32Array; metadata?: Metadata }>();

  constructor(readonly dimensions: number) {}

  async upsert(records: VectorRecord[]): Promise<void> {
    for (const r of records) this.items.set(r.id, { vector: toUnit(r.vector, this.dimensions), ...(r.metadata ? { metadata: r.metadata } : {}) });
  }

  async query(vector: Float32Array | number[], k: number, filter?: Filter): Promise<QueryResult[]> {
    const q = toUnit(vector, this.dimensions);
    const out: QueryResult[] = [];
    for (const [id, item] of this.items) {
      if (!matches(item.metadata, filter)) continue;
      out.push({ id, score: dot(q, item.vector), ...(item.metadata ? { metadata: item.metadata } : {}) });
    }
    return out.sort((a, b) => b.score - a.score).slice(0, k);
  }

  async delete(ids: string[]): Promise<void> {
    ids.forEach((id) => this.items.delete(id));
  }

  async count(): Promise<number> {
    return this.items.size;
  }
}
