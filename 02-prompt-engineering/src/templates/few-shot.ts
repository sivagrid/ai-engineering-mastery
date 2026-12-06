import { escapeForPrompt } from "./prompt-template.js";

export interface Example {
  input: string;
  output: string;
}

const STOP = new Set(["the", "a", "an", "and", "or", "to", "of", "in", "is", "it", "my", "i", "for", "on", "with", "was", "this", "that", "me"]);

export function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 1 && !STOP.has(t)),
  );
}

/** Jaccard similarity of token sets — a cheap stand-in for embedding similarity (see Book 06). */
export function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size && !b.size) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return inter / (a.size + b.size - inter);
}

/**
 * Dynamic few-shot selection: pick the k examples most similar to the query, but keep label diversity
 * so the model isn't biased toward one class (at most `maxPerOutput` examples with the same output).
 */
export function selectExamples(query: string, pool: Example[], k = 3, maxPerOutput = 1): Example[] {
  const q = tokenize(query);
  const ranked = pool
    .map((ex) => ({ ex, score: jaccard(q, tokenize(ex.input)) }))
    .sort((a, b) => b.score - a.score);
  const chosen: Example[] = [];
  const perOutput = new Map<string, number>();
  for (const { ex } of ranked) {
    const n = perOutput.get(ex.output) ?? 0;
    if (n >= maxPerOutput) continue;
    chosen.push(ex);
    perOutput.set(ex.output, n + 1);
    if (chosen.length === k) break;
  }
  return chosen;
}

export function formatExamples(examples: Example[], inputTag = "ticket", outputTag = "label"): string {
  if (!examples.length) return "";
  const body = examples
    .map((e) => `<example>\n<${inputTag}>${escapeForPrompt(e.input)}</${inputTag}>\n<${outputTag}>${e.output}</${outputTag}>\n</example>`)
    .join("\n");
  return `<examples>\n${body}\n</examples>`;
}
