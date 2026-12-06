export type Vec = number[] | Float32Array;

function check(a: Vec, b: Vec): void {
  if (a.length !== b.length) throw new Error(`dimension mismatch: ${a.length} vs ${b.length}`);
}

export function dot(a: Vec, b: Vec): number {
  check(a, b);
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!;
  return s;
}

export const norm = (a: Vec): number => Math.sqrt(dot(a, a));

/** Cosine similarity in [-1, 1]; 0 for zero vectors. */
export function cosine(a: Vec, b: Vec): number {
  const d = norm(a) * norm(b);
  return d === 0 ? 0 : dot(a, b) / d;
}

export function euclidean(a: Vec, b: Vec): number {
  check(a, b);
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i]! - b[i]!) ** 2;
  return Math.sqrt(s);
}

/** L2-normalise. After this, cosine(a,b) === dot(a,b) and ‖a−b‖² = 2 − 2·cos. */
export function normalize(a: Vec): Float32Array {
  const n = norm(a);
  const out = new Float32Array(a.length);
  if (n === 0) return out;
  for (let i = 0; i < a.length; i++) out[i] = a[i]! / n;
  return out;
}

export interface Neighbour {
  index: number;
  score: number;
}

/** Exact (brute-force) top-k by cosine — the baseline every ANN index is measured against. */
export function topK(query: Vec, vectors: Vec[], k: number): Neighbour[] {
  return vectors
    .map((v, index) => ({ index, score: cosine(query, v) }))
    .sort((x, y) => y.score - x.score)
    .slice(0, k);
}
