import { column, mean, std, type Matrix, type Vector } from "../math/linalg.js";
import { Rng } from "../math/random.js";

/**
 * Z-score standardisation. Fit on the TRAINING set only, then transform train and test,
 * otherwise test statistics leak into training (data leakage).
 */
export class StandardScaler {
  private means: Vector = [];
  private stds: Vector = [];

  fit(X: Matrix): this {
    const cols = X[0]?.length ?? 0;
    this.means = Array.from({ length: cols }, (_, j) => mean(column(X, j)));
    this.stds = Array.from({ length: cols }, (_, j) => std(column(X, j)) || 1);
    return this;
  }

  transform(X: Matrix): Matrix {
    if (!this.means.length) throw new Error("StandardScaler: call fit() before transform()");
    return X.map((row) => row.map((x, j) => (x - this.means[j]!) / this.stds[j]!));
  }

  fitTransform(X: Matrix): Matrix {
    return this.fit(X).transform(X);
  }
}

export interface Split {
  XTrain: Matrix;
  yTrain: Vector;
  XTest: Matrix;
  yTest: Vector;
}

export function trainTestSplit(X: Matrix, y: Vector, testRatio = 0.2, seed = 7): Split {
  if (X.length !== y.length) throw new Error("trainTestSplit: X and y lengths differ");
  if (testRatio <= 0 || testRatio >= 1) throw new Error("trainTestSplit: testRatio must be in (0,1)");
  const idx = new Rng(seed).shuffle(X.map((_, i) => i));
  const nTest = Math.max(1, Math.round(X.length * testRatio));
  const test = idx.slice(0, nTest);
  const train = idx.slice(nTest);
  return {
    XTrain: train.map((i) => X[i]!),
    yTrain: train.map((i) => y[i]!),
    XTest: test.map((i) => X[i]!),
    yTest: test.map((i) => y[i]!),
  };
}

export function oneHot(labels: Vector, numClasses: number): Matrix {
  return labels.map((l) => {
    if (!Number.isInteger(l) || l < 0 || l >= numClasses) throw new Error(`oneHot: invalid label ${l}`);
    const row = new Array<number>(numClasses).fill(0);
    row[l] = 1;
    return row;
  });
}

/** k-fold cross-validation index generator. */
export function kFoldIndices(n: number, k: number, seed = 11): { train: number[]; test: number[] }[] {
  if (k < 2 || k > n) throw new Error("kFold: need 2 <= k <= n");
  const idx = new Rng(seed).shuffle(Array.from({ length: n }, (_, i) => i));
  const folds: number[][] = Array.from({ length: k }, () => []);
  idx.forEach((v, i) => folds[i % k]!.push(v));
  return folds.map((test, f) => ({ test, train: folds.filter((_, g) => g !== f).flat() }));
}
