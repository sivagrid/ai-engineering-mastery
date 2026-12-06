import { critique, triage } from "../agents/rule-specialists.js";
import { CostMeter, type Finding, type PatternResult, type Specialist } from "../types.js";

/** Merge findings from several agents: one per issue, keeping the highest severity and crediting all agents. */
export function aggregate(findings: Finding[]): Finding[] {
  const rank = { high: 3, medium: 2, low: 1 } as const;
  const byIssue = new Map<string, Finding>();
  for (const f of findings) {
    const prev = byIssue.get(f.issue);
    if (!prev) byIssue.set(f.issue, { ...f });
    else {
      if (rank[f.severity] > rank[prev.severity]) prev.severity = f.severity;
      if (!prev.agent.split("+").includes(f.agent)) prev.agent += `+${f.agent}`;
    }
  }
  return [...byIssue.values()].sort((a, b) => rank[b.severity] - rank[a.severity]);
}

/** 1. Single agent: one generalist prompt does everything. Cheapest; misses specialist issues. */
export async function singleAgent(code: string, generalist: Specialist): Promise<PatternResult> {
  const meter = new CostMeter();
  return { pattern: "single", findings: aggregate(await generalist.review(code, [], meter)), meter };
}

/** 2. Sequential pipeline: each specialist sees previous findings (hand-off), so it avoids duplicates. */
export async function pipeline(code: string, specialists: Specialist[]): Promise<PatternResult> {
  const meter = new CostMeter();
  const findings: Finding[] = [];
  for (const s of specialists) findings.push(...(await s.review(code, findings, meter)));
  return { pattern: "pipeline", findings: aggregate(findings), meter };
}

/** 3. Parallel fan-out / fan-in: specialists work independently and concurrently; an aggregator merges. */
export async function parallel(code: string, specialists: Specialist[]): Promise<PatternResult> {
  const meter = new CostMeter();
  const results = await Promise.all(specialists.map((s) => s.review(code, [], meter)));
  return { pattern: "parallel", findings: aggregate(results.flat()), meter };
}

/** 4. Supervisor: a cheap triage step routes the task only to relevant specialists. */
export async function supervisor(code: string, specialists: Specialist[]): Promise<PatternResult> {
  const meter = new CostMeter();
  const wanted = await triage(code, meter);
  const chosen = specialists.filter((s) => wanted.includes(s.name));
  const results = await Promise.all(chosen.map((s) => s.review(code, [], meter)));
  return { pattern: "supervisor", findings: aggregate(results.flat()), meter, notes: [`routed to: ${chosen.map((s) => s.name).join(", ") || "none"}`] };
}

/** 5. Debate / critique: parallel proposals, then a critic challenges each finding and a judge keeps defensible ones. */
export async function debate(code: string, specialists: Specialist[]): Promise<PatternResult> {
  const first = await parallel(code, specialists);
  const verdicts = await critique(code, first.findings, first.meter);
  const kept = verdicts.filter((v) => v.keep).map((v) => v.finding);
  const dropped = verdicts.filter((v) => !v.keep).map((v) => `dropped ${v.finding.issue}: ${v.reason}`);
  return { pattern: "debate", findings: kept, meter: first.meter, notes: dropped };
}

/**
 * 6. Blackboard: agents read a shared board and post contributions until no agent adds anything new
 * (or a round limit). Here a "fixer" responds to findings with patch suggestions.
 */
export interface BoardEntry {
  kind: "finding" | "patch";
  issue: string;
  by: string;
  text: string;
}
const PATCHES: Record<string, string> = {
  "sql-injection": "Use parameterised queries: db.query('... WHERE customer = $1', [customer])",
  "command-injection": "Use execFile with an argument array and validate the path",
  "eval-usage": "Parse with JSON.parse and validate with a schema",
  "hardcoded-secret": "Read from process.env / the vault; rotate the leaked key",
  "n-plus-one": "Batch: SELECT ... WHERE order_id = ANY($1) or Promise.all with a concurrency limit",
  "sync-io": "Use fs.promises.readFile",
  "missing-error-handling": "Wrap in try/catch and return a problem-details error",
  "inefficient-loop": "Consider a vectorised operation",
};

export async function blackboard(code: string, specialists: Specialist[], maxRounds = 4): Promise<PatternResult & { board: BoardEntry[] }> {
  const meter = new CostMeter();
  const board: BoardEntry[] = [];
  for (let round = 1; round <= maxRounds; round++) {
    const before = board.length;
    const known = board.filter((e) => e.kind === "finding").map((e) => ({ issue: e.issue, severity: "low" as const, agent: e.by, evidence: e.text }));
    for (const s of specialists) {
      for (const f of await s.review(code, known, meter)) {
        if (!board.some((e) => e.kind === "finding" && e.issue === f.issue)) board.push({ kind: "finding", issue: f.issue, by: s.name, text: f.evidence });
      }
    }
    const unpatched = board.filter((e) => e.kind === "finding" && !board.some((p) => p.kind === "patch" && p.issue === e.issue));
    if (unpatched.length) {
      meter.add("fixer", 100 + unpatched.length * 40);
      for (const f of unpatched) board.push({ kind: "patch", issue: f.issue, by: "fixer", text: PATCHES[f.issue] ?? "Investigate manually" });
    }
    if (board.length === before) break; // quiescent: nobody contributed this round
  }
  const findings = board.filter((e) => e.kind === "finding").map((e) => ({ issue: e.issue, severity: "medium" as const, agent: e.by, evidence: e.text }));
  return { pattern: "blackboard", findings, meter, board };
}
