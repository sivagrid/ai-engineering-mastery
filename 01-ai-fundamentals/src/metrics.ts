import { mean, type Vector } from "./math/linalg.js";

function check(a: Vector, b: Vector): void {
  if (a.length !== b.length || a.length === 0) throw new Error("metrics: arrays must be non-empty and equal length");
}

// ---- Regression -----------------------------------------------------------
export function mse(yTrue: Vector, yPred: Vector): number {
  check(yTrue, yPred);
  return mean(yTrue.map((y, i) => (y - yPred[i]!) ** 2));
}

export function mae(yTrue: Vector, yPred: Vector): number {
  check(yTrue, yPred);
  return mean(yTrue.map((y, i) => Math.abs(y - yPred[i]!)));
}

/** Coefficient of determination: 1 = perfect, 0 = as good as predicting the mean. */
export function r2(yTrue: Vector, yPred: Vector): number {
  check(yTrue, yPred);
  const m = mean(yTrue);
  const ssRes = yTrue.reduce((s, y, i) => s + (y - yPred[i]!) ** 2, 0);
  const ssTot = yTrue.reduce((s, y) => s + (y - m) ** 2, 0);
  return ssTot === 0 ? 0 : 1 - ssRes / ssTot;
}

// ---- Classification -------------------------------------------------------
export function accuracy(yTrue: Vector, yPred: Vector): number {
  check(yTrue, yPred);
  return yTrue.filter((y, i) => y === yPred[i]).length / yTrue.length;
}

export interface BinaryCounts {
  tp: number;
  fp: number;
  tn: number;
  fn: number;
}

export function binaryCounts(yTrue: Vector, yPred: Vector, positive = 1): BinaryCounts {
  check(yTrue, yPred);
  const c: BinaryCounts = { tp: 0, fp: 0, tn: 0, fn: 0 };
  yTrue.forEach((y, i) => {
    const p = yPred[i] === positive;
    const t = y === positive;
    if (p && t) c.tp++;
    else if (p && !t) c.fp++;
    else if (!p && t) c.fn++;
    else c.tn++;
  });
  return c;
}

export function precision(yTrue: Vector, yPred: Vector, positive = 1): number {
  const { tp, fp } = binaryCounts(yTrue, yPred, positive);
  return tp + fp === 0 ? 0 : tp / (tp + fp);
}

export function recall(yTrue: Vector, yPred: Vector, positive = 1): number {
  const { tp, fn } = binaryCounts(yTrue, yPred, positive);
  return tp + fn === 0 ? 0 : tp / (tp + fn);
}

export function f1(yTrue: Vector, yPred: Vector, positive = 1): number {
  const p = precision(yTrue, yPred, positive);
  const r = recall(yTrue, yPred, positive);
  return p + r === 0 ? 0 : (2 * p * r) / (p + r);
}

/** rows = true class, cols = predicted class */
export function confusionMatrix(yTrue: Vector, yPred: Vector, numClasses: number): number[][] {
  check(yTrue, yPred);
  const m = Array.from({ length: numClasses }, () => new Array<number>(numClasses).fill(0));
  yTrue.forEach((y, i) => m[y]![yPred[i]!]!++);
  return m;
}

/** ROC AUC via the rank statistic (probability a random positive scores above a random negative). */
export function rocAuc(yTrue: Vector, scores: Vector): number {
  check(yTrue, scores);
  const pos = scores.filter((_, i) => yTrue[i] === 1);
  const neg = scores.filter((_, i) => yTrue[i] !== 1);
  if (!pos.length || !neg.length) throw new Error("rocAuc: need both classes");
  let wins = 0;
  for (const p of pos) for (const n of neg) wins += p > n ? 1 : p === n ? 0.5 : 0;
  return wins / (pos.length * neg.length);
}

export function logLoss(yTrue: Vector, probs: Vector, eps = 1e-12): number {
  check(yTrue, probs);
  return -mean(yTrue.map((y, i) => {
    const p = Math.min(Math.max(probs[i]!, eps), 1 - eps);
    return y * Math.log(p) + (1 - y) * Math.log(1 - p);
  }));
}
