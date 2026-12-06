/** Offline relevance metrics. `ranked` = result ids in order; `relevant` = ground-truth ids (binary relevance). */
export function recallAtK(ranked: string[], relevant: string[], k: number): number {
  if (!relevant.length) return 0;
  const top = new Set(ranked.slice(0, k));
  return relevant.filter((r) => top.has(r)).length / relevant.length;
}

export function precisionAtK(ranked: string[], relevant: string[], k: number): number {
  const rel = new Set(relevant);
  return ranked.slice(0, k).filter((r) => rel.has(r)).length / k;
}

/** Reciprocal rank of the first relevant result (0 if none in the list). */
export function reciprocalRank(ranked: string[], relevant: string[]): number {
  const rel = new Set(relevant);
  const i = ranked.findIndex((r) => rel.has(r));
  return i < 0 ? 0 : 1 / (i + 1);
}

/** nDCG@k with binary gains: DCG = Σ rel_i / log2(i+2), normalised by the ideal ordering. */
export function ndcgAtK(ranked: string[], relevant: string[], k: number): number {
  const rel = new Set(relevant);
  const dcg = ranked.slice(0, k).reduce((s, id, i) => s + (rel.has(id) ? 1 / Math.log2(i + 2) : 0), 0);
  const ideal = Array.from({ length: Math.min(k, relevant.length) }, (_, i) => 1 / Math.log2(i + 2)).reduce((a, b) => a + b, 0);
  return ideal === 0 ? 0 : dcg / ideal;
}

export interface Qrel {
  query: string;
  relevant: string[];
}

export interface MetricSummary {
  recallAt5: number;
  mrr: number;
  ndcgAt5: number;
}

export async function evaluate(qrels: Qrel[], search: (q: string) => Promise<string[]>, k = 5): Promise<MetricSummary> {
  let r = 0, m = 0, n = 0;
  for (const { query, relevant } of qrels) {
    const ranked = await search(query);
    r += recallAtK(ranked, relevant, k);
    m += reciprocalRank(ranked, relevant);
    n += ndcgAtK(ranked, relevant, k);
  }
  return { recallAt5: r / qrels.length, mrr: m / qrels.length, ndcgAt5: n / qrels.length };
}
