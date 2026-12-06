export type Severity = "high" | "medium" | "low";

export interface Finding {
  issue: string; // e.g. "sql-injection"
  severity: Severity;
  agent: string;
  evidence: string;
}

export interface ReviewTask {
  id: string;
  code: string;
  issues: string[]; // ground truth
}

/** Counts model calls and (estimated) tokens so patterns can be compared on cost, not just quality. */
export class CostMeter {
  calls = 0;
  tokens = 0;
  readonly byAgent: Record<string, { calls: number; tokens: number }> = {};
  add(agent: string, tokens: number): void {
    this.calls++;
    this.tokens += tokens;
    this.byAgent[agent] ??= { calls: 0, tokens: 0 };
    this.byAgent[agent].calls++;
    this.byAgent[agent].tokens += tokens;
  }
}

export interface Specialist {
  readonly name: string;
  /** context = findings already produced by other agents (pipeline/blackboard patterns). */
  review(code: string, context: Finding[], meter: CostMeter): Promise<Finding[]>;
}

export interface PatternResult {
  pattern: string;
  findings: Finding[];
  meter: CostMeter;
  notes?: string[];
}

export const estimateTokens = (...texts: string[]) => Math.ceil(texts.join(" ").length / 4) + 150; // + prompt overhead
