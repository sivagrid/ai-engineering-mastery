import type { Chunk } from "../data/ingest.js";

const STOPWORDS = new Set(
  "a an and are as at be by can do does for from has have how i if in is it its many may much of on or should the their there this to was what when which who why will with you your we our after before more than".split(" "),
);

/** Lowercase, split on non-alphanumerics, drop stopwords, light suffix stemming. */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9.]+/)
    .map((t) => t.replace(/^\.+|\.+$/g, ""))
    .filter((t) => t.length > 1 && !STOPWORDS.has(t))
    .map(stem);
}

export function stem(t: string): string {
  if (/^\d/.test(t) || t.endsWith("ss")) return t; // "class" must not become "clas"
  for (const suffix of ["ations", "ation", "ments", "ment", "ings", "ing", "ies", "ed", "es", "s"]) {
    if (t.length > suffix.length + 2 && t.endsWith(suffix)) return suffix === "ies" ? t.slice(0, -3) + "y" : t.slice(0, -suffix.length);
  }
  return t;
}

export interface SearchHit {
  chunk: Chunk;
  score: number;
}

/** BM25 over title + section + text. Permission filtering happens BEFORE scoring, so restricted text never ranks. */
export class Bm25Index {
  private readonly docs: { chunk: Chunk; tf: Map<string, number>; len: number }[];
  private readonly df = new Map<string, number>();
  private readonly avgLen: number;

  constructor(chunks: Chunk[], private readonly k1 = 1.2, private readonly b = 0.75) {
    this.docs = chunks.map((chunk) => {
      const tokens = tokenize(`${chunk.title} ${chunk.section} ${chunk.text}`);
      const tf = new Map<string, number>();
      for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
      for (const t of tf.keys()) this.df.set(t, (this.df.get(t) ?? 0) + 1);
      return { chunk, tf, len: tokens.length };
    });
    this.avgLen = this.docs.reduce((s, d) => s + d.len, 0) / Math.max(1, this.docs.length);
  }

  get size() {
    return this.docs.length;
  }

  search(query: string, userGroups: string[], k = 3): SearchHit[] {
    const terms = [...new Set(tokenize(query))];
    const n = this.docs.length;
    return this.docs
      .filter((d) => d.chunk.allowedGroups.some((g) => userGroups.includes(g))) // ACL first
      .map((d) => {
        let score = 0;
        for (const t of terms) {
          const f = d.tf.get(t);
          if (!f) continue;
          const df = this.df.get(t) ?? 0;
          const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
          score += idf * ((f * (this.k1 + 1)) / (f + this.k1 * (1 - this.b + (this.b * d.len) / this.avgLen)));
        }
        return { chunk: d.chunk, score };
      })
      .filter((h) => h.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, k);
  }
}
