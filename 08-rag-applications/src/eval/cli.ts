/** Compare chunking strategies end-to-end. Run: npm run eval  (LLM_PROVIDER=anthropic to grade Claude's answers) */
import { loadConfig } from "../rag/config.js";
import { RagPipeline } from "../rag/pipeline.js";
import { evaluateRag, loadRagEval } from "./rag-eval.js";

try { process.loadEnvFile(); } catch { /* defaults */ }
const cases = loadRagEval();
const rows = [];
let lastFailures: { id: string; reason: string }[] = [];
for (const strategy of ["fixed", "recursive", "markdown"] as const) {
  const rag = RagPipeline.fromConfig(loadConfig({ ...process.env, CHUNK_STRATEGY: strategy }));
  const { chunks } = await rag.ingestDirectory();
  const r = await evaluateRag(rag, cases);
  const pct = (x: number) => `${(x * 100).toFixed(0)}%`;
  rows.push({ strategy, chunks, retrievalHit: pct(r.retrievalHitRate), answerAcc: pct(r.answerAccuracy), citationAcc: pct(r.citationAccuracy), grounded: pct(r.groundedRate), abstention: pct(r.abstentionAccuracy) });
  if (strategy === "markdown") lastFailures = r.failures;
}
console.log(`${cases.length} questions (17 answerable, 3 unanswerable), provider=${process.env.LLM_PROVIDER ?? "mock"}`);
console.table(rows);
if (lastFailures.length) console.log("markdown strategy failures:\n" + lastFailures.map((f) => `  ${f.id}: ${f.reason}`).join("\n"));
