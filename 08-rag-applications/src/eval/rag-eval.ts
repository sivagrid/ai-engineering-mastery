import fs from "node:fs";
import { fileURLToPath } from "node:url";
import type { RagPipeline } from "../rag/pipeline.js";

export interface RagEvalCase {
  id: string;
  question: string;
  expectedDoc: string | null; // null = unanswerable from the corpus
  mustContain: string[];
}

export interface RagEvalResult {
  cases: number;
  retrievalHitRate: number; // expected doc among retrieved chunks (answerable only)
  answerAccuracy: number; // answer contains all required facts (answerable only)
  citationAccuracy: number; // a citation points to the expected doc (answerable only)
  groundedRate: number; // grounding check passed (all)
  abstentionAccuracy: number; // abstained iff unanswerable (all)
  failures: { id: string; reason: string }[];
}

export const loadRagEval = (): RagEvalCase[] => JSON.parse(fs.readFileSync(fileURLToPath(new URL("../../data/rag-eval.json", import.meta.url)), "utf8"));

export async function evaluateRag(rag: RagPipeline, cases: RagEvalCase[]): Promise<RagEvalResult> {
  let hit = 0, correct = 0, cite = 0, grounded = 0, abst = 0;
  const answerable = cases.filter((c) => c.expectedDoc).length;
  const failures: RagEvalResult["failures"] = [];
  for (const c of cases) {
    const r = await rag.ask(c.question);
    if (r.grounding.grounded) grounded++;
    else failures.push({ id: c.id, reason: `ungrounded: ${r.grounding.unsupportedSentences.join(" | ") || r.grounding.invalidCitations.join(",")}` });
    const shouldAbstain = c.expectedDoc === null;
    if (r.grounding.abstained === shouldAbstain) abst++;
    else failures.push({ id: c.id, reason: shouldAbstain ? `should abstain, answered: ${r.answer.slice(0, 80)}` : "abstained on an answerable question" });
    if (!c.expectedDoc) continue;
    if (r.retrieved.some((x) => x.chunkId.startsWith(`${c.expectedDoc}#`))) hit++;
    else failures.push({ id: c.id, reason: "expected document not retrieved" });
    if (c.mustContain.every((m) => r.answer.toLowerCase().includes(m.toLowerCase()))) correct++;
    else if (!r.grounding.abstained) failures.push({ id: c.id, reason: `missing facts ${JSON.stringify(c.mustContain)} in: ${r.answer.slice(0, 80)}` });
    if (r.citations.some((x) => x.docId === c.expectedDoc)) cite++;
  }
  return {
    cases: cases.length,
    retrievalHitRate: hit / answerable,
    answerAccuracy: correct / answerable,
    citationAccuracy: cite / answerable,
    groundedRate: grounded / cases.length,
    abstentionAccuracy: abst / cases.length,
    failures,
  };
}
