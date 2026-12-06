/**
 * Prompt evaluation CLI.
 *   npm run eval                 -> evaluate every variant
 *   npm run eval -- --compare    -> also print case-level regressions vs the baseline
 * Uses LLM_PROVIDER from .env (mock by default — free and deterministic).
 */
import { createProvider, loadEnv } from "../llm/factory.js";
import { classifyBare, classifyDescribed, classifyFewShot } from "../templates/library.js";
import { loadExamplePool, loadTicketCases } from "./datasets.js";
import { compareReports, formatReport, runEval } from "./harness.js";

loadEnv();
const provider = createProvider();
const cases = loadTicketCases();
const variants = [classifyBare, classifyDescribed, classifyFewShot(loadExamplePool(), 3)];

const reports = [];
for (const v of variants) {
  const report = await runEval(provider, v, cases);
  reports.push(report);
  console.log(`\n${"=".repeat(60)}\n${v.description}\n${formatReport(report)}`);
}

console.log(`\n${"=".repeat(60)}\nSummary`);
console.table(reports.map((r) => ({ variant: r.variant, passRate: `${(r.passRate * 100).toFixed(0)}%`, inputTokens: r.inputTokens, outputTokens: r.outputTokens })));

if (process.argv.includes("--compare")) {
  for (const r of reports.slice(1)) {
    const c = compareReports(reports[0]!, r);
    console.log(`${c.candidate} vs ${c.baseline}: Δ ${(c.deltaPassRate * 100).toFixed(0)} pts | fixed [${c.fixed.join(", ")}] | regressed [${c.regressed.join(", ")}]`);
  }
}
