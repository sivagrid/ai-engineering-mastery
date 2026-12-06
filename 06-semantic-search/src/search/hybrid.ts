import type { ScoredDoc } from "./bm25.js";

/**
 * Reciprocal Rank Fusion: score(d) = Σ_lists w_i / (k + rank_i(d)).
 * Uses ranks only, so BM25 scores (unbounded) and cosine scores ([-1,1]) can be combined without normalisation.
 * k = 60 is the value from the original paper (Cormack et al., 2009).
 */
export function reciprocalRankFusion(lists: ScoredDoc[][], k = 60, weights?: number[]): ScoredDoc[] {
  const scores = new Map<string, number>();
  lists.forEach((list, li) => {
    const w = weights?.[li] ?? 1;
    list.forEach((doc, rank) => scores.set(doc.id, (scores.get(doc.id) ?? 0) + w / (k + rank + 1)));
  });
  return [...scores.entries()].map(([id, score]) => ({ id, score })).sort((a, b) => b.score - a.score);
}

/** Alternative: min-max normalise each list then take a weighted sum (sensitive to score distributions). */
export function weightedScoreFusion(lists: ScoredDoc[][], weights: number[]): ScoredDoc[] {
  const scores = new Map<string, number>();
  lists.forEach((list, li) => {
    if (!list.length) return;
    const max = Math.max(...list.map((d) => d.score));
    const min = Math.min(...list.map((d) => d.score));
    for (const d of list) {
      const norm = max === min ? 1 : (d.score - min) / (max - min);
      scores.set(d.id, (scores.get(d.id) ?? 0) + (weights[li] ?? 1) * norm);
    }
  });
  return [...scores.entries()].map(([id, score]) => ({ id, score })).sort((a, b) => b.score - a.score);
}
