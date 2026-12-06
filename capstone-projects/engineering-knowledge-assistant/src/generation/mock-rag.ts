import { contentTerms as terms } from "./text-utils.js";
import { MockProvider } from "../llm/mock-provider.js";
import { ABSTAIN } from "./prompt.js";

/**
 * Offline stand-in for the generator: an *extractive* answerer.
 * Parses the <document> blocks from the prompt, picks the sentences that best overlap the question, and cites them.
 * Abstains when overlap is too low — mimicking the "I don't know" instruction. Not a language model.
 */
export function createExtractiveRagMock(minOverlap = 0.34): MockProvider {
  return new MockProvider((_req, prompt) => {
    const question = prompt.match(/<question>([\s\S]*?)<\/question>/)?.[1] ?? "";
    const q = new Set(terms(question));
    const docs = [...prompt.matchAll(/<document index="(\d+)">[\s\S]*?<content>([\s\S]*?)<\/content>/g)].map((m) => ({ index: Number(m[1]), text: m[2]! }));
    const scored = docs.flatMap((d) =>
      d.text.split(/(?<=[.!?])\s+/).map((sentence) => {
        const s = new Set(terms(sentence));
        let hits = 0;
        for (const t of q) if (s.has(t)) hits++;
        return { sentence: sentence.trim(), index: d.index, score: q.size ? hits / q.size : 0 };
      }),
    );
    scored.sort((a, b) => b.score - a.score);
    const best = scored.filter((s) => s.score >= minOverlap).slice(0, 2);
    if (!best.length) return ABSTAIN;
    return best.map((b) => `${b.sentence.replace(/\.$/, "")} [${b.index}].`).join(" ");
  });
}
