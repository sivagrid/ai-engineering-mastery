import { estimateTokens, type CompletionRequest, type CompletionResponse, type LlmProvider } from "./types.js";

export type MockHandler = (request: CompletionRequest, prompt: string) => string;

/**
 * Deterministic, offline LLM stand-in.
 *
 * It is NOT a language model. It implements a few transparent heuristics that react to the
 * *content of the prompt* so that prompt-engineering experiments are still meaningful offline:
 *
 *  - Classification: reads the allowed labels from a <labels> block. If the prompt also gives
 *    label descriptions ("label: keyword, keyword"), it matches ticket text against those keywords;
 *    with bare labels it can only match the label name itself. Better prompts therefore score higher.
 *  - Extraction: if the prompt asks for JSON, it returns JSON built from simple regexes.
 *  - Otherwise: a short extractive summary (first sentence of the last user message).
 *
 * Pass a custom handler for scripted test responses.
 */
export class MockProvider implements LlmProvider {
  readonly name = "mock";
  readonly calls: CompletionRequest[] = [];

  constructor(private readonly handler: MockHandler = defaultHandler) {}

  async complete(request: CompletionRequest): Promise<CompletionResponse> {
    this.calls.push(request);
    const prompt = [request.system ?? "", ...request.messages.map((m) => m.content)].join("\n");
    const started = Date.now();
    let text = this.handler(request, prompt);
    let stopReason: CompletionResponse["stopReason"] = "end_turn";
    for (const stop of request.stopSequences ?? []) {
      const i = text.indexOf(stop);
      if (i >= 0) {
        text = text.slice(0, i);
        stopReason = "stop_sequence";
      }
    }
    const maxChars = (request.maxTokens ?? 4096) * 4;
    if (text.length > maxChars) {
      text = text.slice(0, maxChars);
      stopReason = "max_tokens";
    }
    return {
      text,
      model: "mock-1",
      stopReason,
      usage: { inputTokens: estimateTokens(prompt), outputTokens: estimateTokens(text) },
      latencyMs: Date.now() - started,
    };
  }
}

function lastUserMessage(request: CompletionRequest): string {
  return [...request.messages].reverse().find((m) => m.role === "user")?.content ?? "";
}

/** Extract the text inside the LAST <tag>...</tag> block (the actual input, after any few-shot examples). */
export function lastTag(text: string, tag: string): string | undefined {
  const matches = [...text.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "g"))];
  return matches.at(-1)?.[1]?.trim();
}

function classify(prompt: string, input: string): string | undefined {
  const labelsBlock = lastTag(prompt, "labels");
  if (!labelsBlock) return undefined;
  const lower = input.toLowerCase();
  const entries = labelsBlock
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-*\s]+/, "").trim())
    .filter(Boolean)
    .map((line) => {
      const [label, desc = ""] = line.split(/:(.*)/s).map((s) => s.trim());
      const keywords = [label!.toLowerCase(), ...desc.toLowerCase().split(/[,;]|\bor\b/).map((k) => k.trim()).filter((k) => k.length > 2)];
      return { label: label!, keywords };
    });
  let best = { label: entries.find((e) => e.label.toLowerCase() === "other")?.label ?? entries[0]?.label ?? "unknown", score: 0 };
  for (const e of entries) {
    const score = e.keywords.filter((k) => lower.includes(k)).length;
    if (score > best.score) best = { label: e.label, score };
  }
  return best.label;
}

function extractJson(input: string): string {
  const email = input.match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0] ?? null;
  const orderId = input.match(/\b(?:order|ord)[\s#:-]*([A-Z0-9-]{4,})/i)?.[1] ?? null;
  const amount = input.match(/[$€£]\s?(\d+(?:[.,]\d{2})?)/)?.[1] ?? null;
  const name = input.match(/\b(?:I am|I'm|my name is|this is)\s+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)/)?.[1] ?? null;
  return JSON.stringify({ name, email, order_id: orderId, amount: amount ? Number(amount.replace(",", ".")) : null });
}

const defaultHandler: MockHandler = (request, prompt) => {
  const input = lastTag(prompt, "ticket") ?? lastTag(prompt, "input") ?? lastTag(prompt, "text") ?? lastUserMessage(request);
  const label = classify(prompt, input);
  if (label) return /json/i.test(prompt) ? JSON.stringify({ label, confidence: 0.8 }) : label;
  if (/\bjson\b/i.test(prompt)) return "```json\n" + extractJson(input) + "\n```";
  const first = input.split(/(?<=[.!?])\s/)[0] ?? input;
  return `Summary: ${first.trim()}`;
};
