import { terms } from "../embeddings/text.js";

export interface ScoredDoc {
  id: string;
  score: number;
}

/**
 * Okapi BM25 lexical ranking.
 *   score(q,d) = Σ_t IDF(t) · tf(t,d)·(k1+1) / (tf(t,d) + k1·(1 − b + b·|d|/avgdl))
 * k1 controls term-frequency saturation (1.2–2.0), b controls length normalisation (0.75 typical).
 */
export class Bm25Index {
  private docs: { id: string; tf: Map<string, number>; length: number }[] = [];
  private df = new Map<string, number>();
  private avgdl = 0;

  constructor(private readonly k1 = 1.2, private readonly b = 0.75) {}

  add(id: string, text: string): void {
    const tokens = terms(text);
    const tf = new Map<string, number>();
    for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
    for (const t of tf.keys()) this.df.set(t, (this.df.get(t) ?? 0) + 1);
    this.docs.push({ id, tf, length: tokens.length });
    this.avgdl = this.docs.reduce((s, d) => s + d.length, 0) / this.docs.length;
  }

  idf(term: string): number {
    const n = this.df.get(term) ?? 0;
    const N = this.docs.length;
    return Math.log(1 + (N - n + 0.5) / (n + 0.5)); // always positive variant
  }

  search(query: string, k = 10): ScoredDoc[] {
    const q = [...new Set(terms(query))];
    const scored = this.docs.map((d) => {
      let score = 0;
      for (const t of q) {
        const f = d.tf.get(t);
        if (!f) continue;
        score += (this.idf(t) * f * (this.k1 + 1)) / (f + this.k1 * (1 - this.b + (this.b * d.length) / this.avgdl));
      }
      return { id: d.id, score };
    });
    return scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score).slice(0, k);
  }

  get size(): number {
    return this.docs.length;
  }
}
