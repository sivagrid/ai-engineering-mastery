import type { Finding, PatternResult, ReviewTask } from "./types.js";

export interface Score {
  tp: number;
  fp: number;
  fn: number;
}

export function score(task: ReviewTask, findings: Finding[]): Score {
  const found = new Set(findings.map((f) => f.issue));
  const truth = new Set(task.issues);
  return {
    tp: [...found].filter((i) => truth.has(i)).length,
    fp: [...found].filter((i) => !truth.has(i)).length,
    fn: [...truth].filter((i) => !found.has(i)).length,
  };
}

export interface PatternSummary {
  pattern: string;
  precision: number;
  recall: number;
  f1: number;
  calls: number;
  tokens: number;
}

export function summarise(pattern: string, runs: { task: ReviewTask; result: PatternResult }[]): PatternSummary {
  const t = runs.reduce((acc, r) => {
    const s = score(r.task, r.result.findings);
    return { tp: acc.tp + s.tp, fp: acc.fp + s.fp, fn: acc.fn + s.fn };
  }, { tp: 0, fp: 0, fn: 0 });
  const precision = t.tp + t.fp ? t.tp / (t.tp + t.fp) : 1;
  const recall = t.tp + t.fn ? t.tp / (t.tp + t.fn) : 1;
  return {
    pattern,
    precision,
    recall,
    f1: precision + recall ? (2 * precision * recall) / (precision + recall) : 0,
    calls: runs.reduce((s, r) => s + r.result.meter.calls, 0),
    tokens: runs.reduce((s, r) => s + r.result.meter.tokens, 0),
  };
}
