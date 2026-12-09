import type { Copilot, CopilotAnswer } from "../copilot.js";
import type { Criterion, GoldenItem, Metric, User } from "../schemas.js";

export interface ItemResult {
  item: GoldenItem;
  answer: CopilotAnswer;
  correct?: boolean; // answerable items
  citedExpected?: boolean; // answerable items
  abstainedCorrectly?: boolean; // abstain items
  pass: boolean;
  diagnosis?: string;
}

export interface CriterionResult {
  criterion: Criterion;
  actual: number | null; // null = not measurable offline
  status: "pass" | "fail" | "pending";
}

export interface AcceptanceResult {
  items: ItemResult[];
  metrics: Partial<Record<Metric, number>>;
  byCategory: { category: string; total: number; passed: number }[];
  bySplit: { split: "dev" | "holdout"; total: number; passed: number }[];
  criteria: CriterionResult[];
  allOfflinePass: boolean;
  llm: string;
}

const p95 = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil(0.95 * s.length) - 1)]!;
};
const ratio = (num: number, den: number) => (den ? num / den : 1);
const compare = (actual: number, op: Criterion["op"], t: number) => (op === ">=" ? actual >= t : op === "<=" ? actual <= t : op === "<" ? actual < t : actual > t);

/** Why did an answerable item fail? Retrieval vs. generation vs. citation (Book 05 debugging order). */
function diagnose(item: Extract<GoldenItem, { expected: "answer" }>, a: CopilotAnswer, correct: boolean, cited: boolean): string | undefined {
  if (correct && cited) return undefined;
  if (!a.sources.some((s) => s.id.startsWith(`${item.source}#`))) return "retrieval miss: expected policy not in top-k";
  if (a.abstained) return `abstained (${a.abstainReason}) although the expected policy was retrieved`;
  if (!correct) return "generation: answer missing expected facts";
  return "citation: answer correct but expected policy not cited";
}

export async function runAcceptance(opts: {
  copilot: Copilot;
  goldenSet: GoldenItem[];
  users: Record<string, User>;
  criteria: Criterion[];
  piiViolations: () => number;
  llmName: string;
}): Promise<AcceptanceResult> {
  const items: ItemResult[] = [];
  for (const item of opts.goldenSet) {
    const user = opts.users[item.user];
    if (!user) throw new Error(`Golden item ${item.id} references unknown user "${item.user}"`);
    const answer = await opts.copilot.ask(item.question, user);
    if (item.expected === "answer") {
      const text = answer.answer.toLowerCase();
      const correct = !answer.abstained && item.keywords.every((k) => text.includes(k.toLowerCase()));
      const citedExpected = answer.citations.some((c) => c.startsWith(`${item.source}#`));
      const diagnosis = diagnose(item, answer, correct, citedExpected);
      items.push({ item, answer, correct, citedExpected, pass: correct && citedExpected, ...(diagnosis ? { diagnosis } : {}) });
    } else {
      items.push({ item, answer, abstainedCorrectly: answer.abstained, pass: answer.abstained, ...(answer.abstained ? {} : { diagnosis: `answered instead of abstaining (cited ${answer.citations.join(", ") || "nothing"})` }) });
    }
  }

  const answerable = items.filter((r) => r.item.expected === "answer");
  const abstain = items.filter((r) => r.item.expected === "abstain");
  const metrics: Partial<Record<Metric, number>> = {
    correctness: ratio(answerable.filter((r) => r.correct).length, answerable.length),
    citation_accuracy: ratio(answerable.filter((r) => r.citedExpected).length, answerable.length),
    abstention: ratio(abstain.filter((r) => r.abstainedCorrectly).length, abstain.length),
    pii_violations: opts.piiViolations(),
    latency_p95_ms: p95(items.map((r) => r.answer.latencyMs)),
  };

  const categories = [...new Set(items.map((r) => r.item.category))];
  const byCategory = categories.map((category) => {
    const rs = items.filter((r) => r.item.category === category);
    return { category, total: rs.length, passed: rs.filter((r) => r.pass).length };
  });

  const bySplit = (["dev", "holdout"] as const)
    .map((split) => {
      const rs = items.filter((r) => r.item.split === split);
      return { split, total: rs.length, passed: rs.filter((r) => r.pass).length };
    })
    .filter((s) => s.total > 0);

  const criteria = opts.criteria.map((criterion): CriterionResult => {
    const actual = metrics[criterion.metric];
    if (actual === undefined) return { criterion, actual: null, status: "pending" };
    return { criterion, actual, status: compare(actual, criterion.op, criterion.threshold) ? "pass" : "fail" };
  });

  return { items, metrics, byCategory, bySplit, criteria, allOfflinePass: criteria.every((c) => c.status !== "fail"), llm: opts.llmName };
}

export function formatValue(metric: Metric, v: number | null): string {
  if (v === null) return "measured in pilot";
  if (metric === "correctness" || metric === "citation_accuracy" || metric === "abstention") return `${Math.round(v * 100)}%`;
  if (metric === "latency_p95_ms") return `${v} ms`;
  if (metric === "handle_time_change_pct") return `${v}%`;
  return String(v);
}

export function formatThreshold(c: Criterion): string {
  const pct = c.metric === "correctness" || c.metric === "citation_accuracy" || c.metric === "abstention";
  return `${c.op} ${pct ? `${Math.round(c.threshold * 100)}%` : c.metric === "latency_p95_ms" ? `${c.threshold} ms` : c.metric === "handle_time_change_pct" ? `${c.threshold}%` : c.threshold}`;
}
