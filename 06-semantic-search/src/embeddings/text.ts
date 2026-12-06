import { preTokenize } from "./bpe.js";

const STOP = new Set("a an the and or but of to in on for with at by from is are was were be been it this that as i you we they my our your".split(" "));

export function terms(text: string): string[] {
  return preTokenize(text).filter((t) => /[a-z0-9]/.test(t) && !STOP.has(t));
}

/**
 * TF-IDF vectoriser: weight = (term frequency in doc) × log((1 + N) / (1 + df)) + 1, then L2-normalised.
 * Sparse lexical vectors: excellent for exact keywords, blind to synonyms ("car" vs "automobile").
 */
export class TfidfVectorizer {
  private vocab = new Map<string, number>();
  private idf: number[] = [];

  fit(docs: string[]): this {
    const df = new Map<string, number>();
    for (const d of docs) for (const t of new Set(terms(d))) df.set(t, (df.get(t) ?? 0) + 1);
    this.vocab = new Map([...df.keys()].sort().map((t, i) => [t, i]));
    this.idf = [...this.vocab.keys()].map((t) => Math.log((1 + docs.length) / (1 + df.get(t)!)) + 1);
    return this;
  }

  transform(text: string): Float32Array {
    if (!this.vocab.size) throw new Error("TfidfVectorizer: call fit() first");
    const v = new Float32Array(this.vocab.size);
    for (const t of terms(text)) {
      const i = this.vocab.get(t);
      if (i !== undefined) v[i]! += this.idf[i]!;
    }
    let n = 0;
    for (const x of v) n += x * x;
    n = Math.sqrt(n);
    if (n > 0) for (let i = 0; i < v.length; i++) v[i]! /= n;
    return v;
  }

  get vocabularySize(): number {
    return this.vocab.size;
  }
}
