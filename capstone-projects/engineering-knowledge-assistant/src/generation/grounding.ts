import { contentTerms as terms } from "./text-utils.js";
import type { RetrievedChunk } from "../retrieval/retriever.js";
import { ABSTAIN } from "./prompt.js";

export interface GroundingReport {
  grounded: boolean;
  abstained: boolean;
  citedIndexes: number[];
  invalidCitations: number[];
  unsupportedSentences: string[];
}

/**
 * Post-generation verification (cheap, deterministic):
 *  - every [n] must refer to a provided document
 *  - every sentence must carry a citation, and share enough content words with the cited documents
 * Production systems add an LLM-based faithfulness judge (see Book 05, Evaluating RAG).
 */
export function checkGrounding(answer: string, retrieved: RetrievedChunk[], minSupport = 0.5): GroundingReport {
  const abstained = answer.trim().startsWith(ABSTAIN.slice(0, 20));
  const cited = [...answer.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1]));
  const invalid = [...new Set(cited.filter((n) => n < 1 || n > retrieved.length))];
  const unsupported: string[] = [];
  if (!abstained) {
    for (const sentence of answer.split(/(?<=[.!?])\s+/).filter((s) => s.trim())) {
      const refs = [...sentence.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])).filter((n) => n >= 1 && n <= retrieved.length);
      const words = terms(sentence.replace(/\[\d+\]/g, ""));
      if (!words.length) continue;
      if (!refs.length) {
        unsupported.push(sentence.trim());
        continue;
      }
      const source = new Set(refs.flatMap((n) => terms(retrieved[n - 1]!.chunk.text)));
      const support = words.filter((w) => source.has(w)).length / words.length;
      if (support < minSupport) unsupported.push(sentence.trim());
    }
  }
  return {
    grounded: abstained || (cited.length > 0 && invalid.length === 0 && unsupported.length === 0),
    abstained,
    citedIndexes: [...new Set(cited)],
    invalidCitations: invalid,
    unsupportedSentences: unsupported,
  };
}
