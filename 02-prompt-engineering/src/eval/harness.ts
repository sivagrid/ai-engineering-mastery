import type { LlmProvider } from "../llm/types.js";
import type { PromptVariant } from "../templates/library.js";

/** A check inspects the model output for one case and returns pass/fail with a reason. */
export type Check = (output: string, expected: string | undefined) => { pass: boolean; reason?: string };

export const checks = {
  /** Case-insensitive exact match after trimming and stripping trailing punctuation. */
  equalsExpected: ((output, expected) => {
    const norm = (s: string) => s.trim().toLowerCase().replace(/[.!\s]+$/, "");
    const pass = expected !== undefined && norm(output) === norm(expected);
    return pass ? { pass } : { pass, reason: `expected "${expected}", got "${output.trim().slice(0, 60)}"` };
  }) satisfies Check,
  maxWords:
    (n: number): Check =>
    (output) => {
      const words = output.trim().split(/\s+/).length;
      return words <= n ? { pass: true } : { pass: false, reason: `${words} words > ${n}` };
    },
  matches:
    (re: RegExp): Check =>
    (output) =>
      re.test(output) ? { pass: true } : { pass: false, reason: `does not match ${re}` },
  notContains:
    (s: string): Check =>
    (output) =>
      output.toLowerCase().includes(s.toLowerCase()) ? { pass: false, reason: `contains "${s}"` } : { pass: true },
};

export interface EvalCase<V> {
  id: string;
  vars: V;
  expected?: string;
  tags?: string[];
}

export interface CaseResult {
  id: string;
  pass: boolean;
  output: string;
  reasons: string[];
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  tags: string[];
}

export interface EvalReport {
  variant: string;
  provider: string;
  passRate: number;
  passed: number;
  total: number;
  inputTokens: number;
  outputTokens: number;
  avgLatencyMs: number;
  byTag: Record<string, { passed: number; total: number }>;
  results: CaseResult[];
}

/** Run every case through one prompt variant, with bounded concurrency. */
export async function runEval<V>(
  provider: LlmProvider,
  variant: PromptVariant<V>,
  cases: EvalCase<V>[],
  caseChecks: Check[] = [checks.equalsExpected],
  concurrency = 4,
): Promise<EvalReport> {
  const results: CaseResult[] = new Array(cases.length);
  let next = 0;
  async function worker() {
    while (next < cases.length) {
      const i = next++;
      const c = cases[i]!;
      try {
        const res = await provider.complete(variant.build(c.vars));
        const outcomes = caseChecks.map((check) => check(res.text, c.expected));
        results[i] = {
          id: c.id,
          pass: outcomes.every((o) => o.pass),
          output: res.text,
          reasons: outcomes.filter((o) => !o.pass).map((o) => o.reason ?? "failed"),
          inputTokens: res.usage.inputTokens,
          outputTokens: res.usage.outputTokens,
          latencyMs: res.latencyMs,
          tags: c.tags ?? [],
        };
      } catch (e) {
        results[i] = { id: c.id, pass: false, output: "", reasons: [`error: ${(e as Error).message}`], inputTokens: 0, outputTokens: 0, latencyMs: 0, tags: c.tags ?? [] };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, cases.length) }, worker));

  const byTag: EvalReport["byTag"] = {};
  for (const r of results) for (const t of r.tags) {
    byTag[t] ??= { passed: 0, total: 0 };
    byTag[t].total++;
    if (r.pass) byTag[t].passed++;
  }
  const passed = results.filter((r) => r.pass).length;
  return {
    variant: variant.name,
    provider: provider.name,
    passRate: passed / results.length,
    passed,
    total: results.length,
    inputTokens: results.reduce((s, r) => s + r.inputTokens, 0),
    outputTokens: results.reduce((s, r) => s + r.outputTokens, 0),
    avgLatencyMs: results.reduce((s, r) => s + r.latencyMs, 0) / results.length,
    byTag,
    results,
  };
}

export interface Comparison {
  baseline: string;
  candidate: string;
  deltaPassRate: number;
  fixed: string[];
  regressed: string[];
}

/** Case-level diff between two runs — regressions matter more than the headline number. */
export function compareReports(baseline: EvalReport, candidate: EvalReport): Comparison {
  const base = new Map(baseline.results.map((r) => [r.id, r.pass]));
  const fixed: string[] = [];
  const regressed: string[] = [];
  for (const r of candidate.results) {
    const before = base.get(r.id);
    if (before === false && r.pass) fixed.push(r.id);
    if (before === true && !r.pass) regressed.push(r.id);
  }
  return { baseline: baseline.variant, candidate: candidate.variant, deltaPassRate: candidate.passRate - baseline.passRate, fixed, regressed };
}

export function formatReport(r: EvalReport): string {
  const lines = [
    `Variant: ${r.variant}  (provider: ${r.provider})`,
    `Pass rate: ${(r.passRate * 100).toFixed(1)}%  (${r.passed}/${r.total})`,
    `Tokens: ${r.inputTokens} in / ${r.outputTokens} out   Avg latency: ${r.avgLatencyMs.toFixed(0)} ms`,
  ];
  const tags = Object.entries(r.byTag);
  if (tags.length) lines.push("By tag: " + tags.map(([t, v]) => `${t} ${v.passed}/${v.total}`).join(", "));
  const failures = r.results.filter((x) => !x.pass);
  if (failures.length) {
    lines.push("Failures:");
    for (const f of failures) lines.push(`  - ${f.id}: ${f.reasons.join("; ")}`);
  }
  return lines.join("\n");
}
