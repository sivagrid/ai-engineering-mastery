import { estimateTokens, type CostMeter, type Finding, type Severity, type Specialist } from "../types.js";

/**
 * Deterministic stand-ins for LLM specialists. Each has a focused "expertise" (a set of detectors).
 * They are intentionally imperfect in realistic ways so coordination patterns show real trade-offs:
 *   - the generalist knows only the most obvious problems
 *   - the performance reviewer over-reports ("inefficient-loop" on any loop) -> false positives a critic can remove
 * With LLM_PROVIDER=anthropic, ClaudeSpecialist replaces these (src/agents/claude-specialist.ts).
 */
type Detector = { issue: string; severity: Severity; test: (code: string) => RegExpMatchArray | null };

const LOOP_WITH_AWAIT = /for\s*\([^)]*\)\s*\{[^}]*await\s+(db\.query|fetch\w*|\w+\.get)\s*\(/s;

export const DETECTORS: Record<string, Detector> = {
  "sql-injection": { issue: "sql-injection", severity: "high", test: (c) => c.match(/query\(\s*["'`][^"'`]*(SELECT|INSERT|UPDATE|DELETE)[^"'`]*["'`]\s*\+/i) },
  "command-injection": { issue: "command-injection", severity: "high", test: (c) => c.match(/\bexec\(\s*["'`][^"'`]*["'`]\s*\+/) },
  "eval-usage": { issue: "eval-usage", severity: "high", test: (c) => c.match(/\beval\s*\(/) },
  "hardcoded-secret": { issue: "hardcoded-secret", severity: "high", test: (c) => c.match(/(sk-(live|test)?-?[A-Za-z0-9]{8,}|api[_-]?key\s*=\s*["'][^"']+["'])/i) },
  "n-plus-one": { issue: "n-plus-one", severity: "medium", test: (c) => c.match(LOOP_WITH_AWAIT) },
  "sync-io": { issue: "sync-io", severity: "medium", test: (c) => c.match(/\b(readFileSync|writeFileSync|execSync)\b/) },
  "inefficient-loop": { issue: "inefficient-loop", severity: "low", test: (c) => c.match(/\bfor\s*\(/) }, // noisy on purpose
  "missing-error-handling": {
    issue: "missing-error-handling",
    severity: "medium",
    test: (c) => (/(\bawait\b|app\.(get|post)\()/.test(c) && !/\btry\s*\{/.test(c) ? c.match(/(\bawait\b|app\.(get|post)\()/) : null),
  },
};

export class RuleSpecialist implements Specialist {
  constructor(readonly name: string, private readonly issues: string[]) {}
  async review(code: string, context: Finding[], meter: CostMeter): Promise<Finding[]> {
    meter.add(this.name, estimateTokens(code, JSON.stringify(context)));
    const known = new Set(context.map((f) => f.issue));
    return this.issues
      .map((id) => DETECTORS[id]!)
      .flatMap((d) => {
        const m = d.test(code);
        return m && !known.has(d.issue) ? [{ issue: d.issue, severity: d.severity, agent: this.name, evidence: m[0].slice(0, 80) }] : [];
      });
  }
}

export const createSecurityReviewer = () => new RuleSpecialist("security", ["sql-injection", "command-injection", "eval-usage", "hardcoded-secret"]);
export const createPerformanceReviewer = () => new RuleSpecialist("performance", ["n-plus-one", "sync-io", "inefficient-loop"]);
export const createReliabilityReviewer = () => new RuleSpecialist("reliability", ["missing-error-handling"]);
/** A single generalist prompt tends to catch only the most obvious issues. */
export const createGeneralist = () => new RuleSpecialist("generalist", ["eval-usage", "hardcoded-secret", "sync-io", "sql-injection"]);

/** Cheap triage agent used by the supervisor to decide which specialists are relevant. */
export async function triage(code: string, meter: CostMeter): Promise<string[]> {
  meter.add("supervisor", Math.ceil(code.length / 8) + 60); // small, cheap call
  const wanted: string[] = [];
  if (/(query\(|exec\(|eval\(|sk-|api[_-]?key|req\.)/i.test(code)) wanted.push("security");
  if (/(for\s*\(|Sync\()/.test(code)) wanted.push("performance");
  if (/(await|app\.(get|post))/.test(code)) wanted.push("reliability");
  return wanted;
}

/** Critic used in the debate pattern: challenges each finding against the code and keeps only defensible ones. */
export async function critique(code: string, findings: Finding[], meter: CostMeter): Promise<{ finding: Finding; keep: boolean; reason: string }[]> {
  meter.add("critic", estimateTokens(code, JSON.stringify(findings)));
  return findings.map((f) => {
    if (f.issue === "inefficient-loop" && !LOOP_WITH_AWAIT.test(code)) return { finding: f, keep: false, reason: "loop does no I/O; linear and fine" };
    return { finding: f, keep: true, reason: "evidence supports the finding" };
  });
}
