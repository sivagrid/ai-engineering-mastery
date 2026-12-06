/** Compare coordination patterns on data/review-tasks.json. LLM_PROVIDER=anthropic uses Claude specialists. */
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { ClaudeSpecialist } from "./agents/claude-specialist.js";
import { createGeneralist, createPerformanceReviewer, createReliabilityReviewer, createSecurityReviewer } from "./agents/rule-specialists.js";
import { summarise } from "./evaluate.js";
import { blackboard, debate, parallel, pipeline, singleAgent, supervisor } from "./patterns/patterns.js";
import type { PatternResult, ReviewTask, Specialist } from "./types.js";

try { process.loadEnvFile(); } catch { /* defaults */ }
export const loadTasks = (): ReviewTask[] => JSON.parse(fs.readFileSync(fileURLToPath(new URL("../data/review-tasks.json", import.meta.url)), "utf8"));

export function createTeam(live = process.env.LLM_PROVIDER === "anthropic"): { generalist: Specialist; specialists: Specialist[] } {
  if (!live) return { generalist: createGeneralist(), specialists: [createSecurityReviewer(), createPerformanceReviewer(), createReliabilityReviewer()] };
  const all = ["sql-injection", "command-injection", "eval-usage", "hardcoded-secret", "n-plus-one", "sync-io", "missing-error-handling"];
  return {
    generalist: new ClaudeSpecialist("generalist", "any problem", all),
    specialists: [
      new ClaudeSpecialist("security", "injection, eval, secrets", all.slice(0, 4)),
      new ClaudeSpecialist("performance", "N+1 queries and blocking I/O", ["n-plus-one", "sync-io"]),
      new ClaudeSpecialist("reliability", "error handling around async/IO and request handlers", ["missing-error-handling"]),
    ],
  };
}

export async function runBenchmark(tasks = loadTasks(), team = createTeam()) {
  const patterns: Record<string, (code: string) => Promise<PatternResult>> = {
    single: (c) => singleAgent(c, team.generalist),
    pipeline: (c) => pipeline(c, team.specialists),
    parallel: (c) => parallel(c, team.specialists),
    supervisor: (c) => supervisor(c, team.specialists),
    debate: (c) => debate(c, team.specialists),
    blackboard: (c) => blackboard(c, team.specialists),
  };
  const summaries = [];
  for (const [name, run] of Object.entries(patterns)) {
    const runs = [];
    for (const task of tasks) runs.push({ task, result: await run(task.code) });
    summaries.push(summarise(name, runs));
  }
  return summaries;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("benchmark.ts")) {
  const rows = await runBenchmark();
  console.log(`${loadTasks().length} review tasks · provider=${process.env.LLM_PROVIDER ?? "mock"}`);
  console.table(rows.map((r) => ({ pattern: r.pattern, precision: r.precision.toFixed(2), recall: r.recall.toFixed(2), f1: r.f1.toFixed(2), calls: r.calls, tokens: r.tokens })));
}
