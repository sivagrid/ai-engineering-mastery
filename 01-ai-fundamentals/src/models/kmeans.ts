import { euclidean, type Matrix, type Vector } from "../math/linalg.js";
import { Rng } from "../math/random.js";

export interface KMeansResult {
  centroids: Matrix;
  labels: number[];
  inertia: number;
  iterations: number;
}

/**
 * k-means clustering with k-means++ initialisation.
 * Alternates: (1) assign each point to its nearest centroid, (2) move centroids to the mean of their points.
 * Inertia (sum of squared distances to the assigned centroid) never increases between iterations.
 */
export function kMeans(X: Matrix, k: number, opts: { maxIter?: number; seed?: number } = {}): KMeansResult {
  const { maxIter = 100, seed = 5 } = opts;
  if (k < 1 || k > X.length) throw new Error(`kMeans: k must be in [1, ${X.length}]`);
  const rng = new Rng(seed);
  const centroids = initPlusPlus(X, k, rng);
  let labels = new Array<number>(X.length).fill(-1);
  let iterations = 0;

  for (; iterations < maxIter; iterations++) {
    const next = X.map((x) => nearest(x, centroids));
    const changed = next.some((l, i) => l !== labels[i]);
    labels = next;
    for (let c = 0; c < k; c++) {
      const members = X.filter((_, i) => labels[i] === c);
      if (!members.length) {
        centroids[c] = [...X[rng.int(X.length)]!]; // re-seed an empty cluster
        continue;
      }
      centroids[c] = members[0]!.map((_, j) => members.reduce((s, m) => s + m[j]!, 0) / members.length);
    }
    if (!changed) break;
  }
  const inertia = X.reduce((s, x, i) => s + euclidean(x, centroids[labels[i]!]!) ** 2, 0);
  return { centroids, labels, inertia, iterations };
}

function nearest(x: Vector, centroids: Matrix): number {
  let best = 0;
  let bestD = Infinity;
  centroids.forEach((c, i) => {
    const d = euclidean(x, c);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

/** k-means++: pick each new centroid with probability proportional to squared distance. */
function initPlusPlus(X: Matrix, k: number, rng: Rng): Matrix {
  const centroids: Matrix = [[...X[rng.int(X.length)]!]];
  while (centroids.length < k) {
    const d2 = X.map((x) => Math.min(...centroids.map((c) => euclidean(x, c) ** 2)));
    const total = d2.reduce((s, v) => s + v, 0);
    let r = rng.next() * total;
    let idx = 0;
    for (; idx < d2.length - 1; idx++) {
      r -= d2[idx]!;
      if (r <= 0) break;
    }
    centroids.push([...X[idx]!]);
  }
  return centroids;
}

/** Elbow method helper: inertia for k = 1..maxK. */
export function elbow(X: Matrix, maxK: number, seed = 5): { k: number; inertia: number }[] {
  return Array.from({ length: maxK }, (_, i) => ({ k: i + 1, inertia: kMeans(X, i + 1, { seed }).inertia }));
}
