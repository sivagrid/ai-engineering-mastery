import fs from "node:fs";
import type { Matrix, Vector } from "../math/linalg.js";
import { Rng } from "../math/random.js";

export interface Dataset {
  X: Matrix;
  y: Vector;
  featureNames: string[];
}

/** y = w·x + b + noise. Used to check that regression recovers known weights. */
export function makeLinear(n: number, weights: Vector, bias: number, noise = 0.1, seed = 1): Dataset {
  const rng = new Rng(seed);
  const X: Matrix = [];
  const y: Vector = [];
  for (let i = 0; i < n; i++) {
    const x = weights.map(() => rng.uniform(-3, 3));
    X.push(x);
    y.push(x.reduce((s, xi, j) => s + xi * weights[j]!, bias) + rng.normal(0, noise));
  }
  return { X, y, featureNames: weights.map((_, j) => `x${j}`) };
}

/** Gaussian blobs around the given centers; label = index of the center. */
export function makeBlobs(nPerCluster: number, centers: Matrix, sd = 0.5, seed = 2): Dataset {
  const rng = new Rng(seed);
  const X: Matrix = [];
  const y: Vector = [];
  centers.forEach((c, label) => {
    for (let i = 0; i < nPerCluster; i++) {
      X.push(c.map((ci) => ci + rng.normal(0, sd)));
      y.push(label);
    }
  });
  return { X, y, featureNames: centers[0]!.map((_, j) => `x${j}`) };
}

/** Two interleaving half circles — not linearly separable, needs a non-linear model. */
export function makeMoons(n: number, noise = 0.1, seed = 3): Dataset {
  const rng = new Rng(seed);
  const X: Matrix = [];
  const y: Vector = [];
  const half = Math.floor(n / 2);
  for (let i = 0; i < n; i++) {
    const upper = i < half;
    const t = Math.PI * rng.next();
    const x = upper ? [Math.cos(t), Math.sin(t)] : [1 - Math.cos(t), 0.5 - Math.sin(t)];
    X.push([x[0]! + rng.normal(0, noise), x[1]! + rng.normal(0, noise)]);
    y.push(upper ? 0 : 1);
  }
  return { X, y, featureNames: ["x0", "x1"] };
}

/** The classic XOR problem: the smallest dataset a linear model cannot solve. */
export function makeXor(): Dataset {
  return { X: [[0, 0], [0, 1], [1, 0], [1, 1]], y: [0, 1, 1, 0], featureNames: ["a", "b"] };
}

/** Load a numeric CSV with a header row. The target column is removed from X. */
export function loadCsv(path: string, target: string): Dataset {
  const raw = fs.readFileSync(path, "utf8").trim();
  const [header, ...lines] = raw.split(/\r?\n/);
  if (!header) throw new Error(`${path}: empty CSV`);
  const cols = header.split(",").map((c) => c.trim());
  const t = cols.indexOf(target);
  if (t < 0) throw new Error(`${path}: target column "${target}" not found in ${cols.join(", ")}`);
  const X: Matrix = [];
  const y: Vector = [];
  lines.forEach((line, i) => {
    const values = line.split(",").map(Number);
    if (values.length !== cols.length || values.some(Number.isNaN)) {
      throw new Error(`${path}: invalid numeric row ${i + 2}: "${line}"`);
    }
    y.push(values[t]!);
    X.push(values.filter((_, j) => j !== t));
  });
  return { X, y, featureNames: cols.filter((_, j) => j !== t) };
}
