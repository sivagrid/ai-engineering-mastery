import Anthropic from "@anthropic-ai/sdk";
import { assertNoPii, EgressBlockedError } from "../data/pii.js";
import { tokenize } from "../retrieval/bm25.js";

export interface LlmRequest {
  system: string;
  user: string;
  maxTokens: number;
}
export interface LlmResponse {
  text: string;
  inputTokens: number;
  outputTokens: number;
}
export interface LlmClient {
  readonly name: string;
  complete(req: LlmRequest): Promise<LlmResponse>;
}

export const ABSTAIN_TEXT = "I can't answer that from the policies available to you.";

/**
 * Deterministic offline model that follows the copilot's system prompt in a simple, inspectable way:
 * - scores each sentence by overlap with the question's terms; policy documents beat tickets on ties;
 * - abstains unless the best sentence covers at least half of the question's terms (a document about a
 *   different region or case doesn't count as an answer);
 * - answers with the best sentence plus the next most relevant sentence from the same document, cited.
 */
export class MockLlm implements LlmClient {
  readonly name = "mock";

  async complete(req: LlmRequest): Promise<LlmResponse> {
    const question = /<question>([\s\S]*?)<\/question>/.exec(req.user)?.[1] ?? "";
    const qTerms = new Set(tokenize(question));
    const docs = [...req.user.matchAll(/<document id="([^"]+)" kind="([^"]+)"[^>]*>([\s\S]*?)<\/document>/g)].map((m, rank) => {
      const [, id = "", kind = "", raw = ""] = m;
      // In a resolved ticket only the resolution answers anything; the customer's text is the question.
      const body = kind === "ticket" ? (raw.split("Resolution:")[1] ?? "") : raw;
      const sentences = body.split(/(?<=[.!?])\s+/).map((s) => ({ text: s.trim(), overlap: new Set(tokenize(s).filter((t) => qTerms.has(t))).size }));
      return { id, rank, penalty: rank * 0.25 + (kind === "ticket" ? 0.5 : 0), sentences };
    });

    let best: { doc: (typeof docs)[number]; index: number; score: number } | undefined;
    for (const doc of docs)
      doc.sentences.forEach((s, index) => {
        const score = s.overlap - doc.penalty;
        if (s.overlap >= 2 && (!best || score > best.score)) best = { doc, index, score };
      });

    let text = ABSTAIN_TEXT;
    if (best && best.doc.sentences[best.index]!.overlap >= Math.max(2, qTerms.size / 2)) {
      const second = best.doc.sentences
        .map((s, i) => ({ ...s, i }))
        .filter((s) => s.i !== best!.index && s.overlap >= 1)
        .sort((a, b) => b.overlap - a.overlap || a.i - b.i)[0];
      const picked = [best.index, ...(second ? [second.i] : [])].sort((a, b) => a - b);
      text = `${picked.map((i) => best!.doc.sentences[i]!.text).join(" ")} [${best.doc.id}]`;
    }
    return { text, inputTokens: Math.ceil((req.system.length + req.user.length) / 4), outputTokens: Math.ceil(text.length / 4) };
  }
}

/** Claude via the first-party SDK. For Claude Platform on AWS or Bedrock, implement LlmClient with that platform's client (README). */
export class AnthropicLlm implements LlmClient {
  readonly name: string;
  constructor(private readonly client: Anthropic, private readonly model: string) {
    this.name = `anthropic:${model}`;
  }

  async complete(req: LlmRequest): Promise<LlmResponse> {
    const res = await this.client.messages.create({
      model: this.model,
      max_tokens: req.maxTokens,
      output_config: { effort: "low" },
      system: req.system,
      messages: [{ role: "user", content: req.user }],
    });
    if (res.stop_reason === "refusal") return { text: ABSTAIN_TEXT, inputTokens: res.usage.input_tokens, outputTokens: res.usage.output_tokens };
    const text = res.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("").trim();
    return { text, inputTokens: res.usage.input_tokens, outputTokens: res.usage.output_tokens };
  }
}

export interface EgressStats {
  requests: number;
  blocked: number;
}

/** Wraps any client: every outbound prompt is scanned; a PII match blocks the request (the brief's invariant). */
export class EgressGuardedLlm implements LlmClient {
  readonly stats: EgressStats = { requests: 0, blocked: 0 };
  constructor(private readonly inner: LlmClient) {}

  get name() {
    return `${this.inner.name}+egress-guard`;
  }

  async complete(req: LlmRequest): Promise<LlmResponse> {
    this.stats.requests++;
    try {
      assertNoPii(`${req.system}\n${req.user}`);
    } catch (e) {
      if (e instanceof EgressBlockedError) this.stats.blocked++;
      throw e;
    }
    return this.inner.complete(req);
  }
}

export function createLlm(cfg: { llmProvider: "mock" | "anthropic"; anthropicApiKey?: string; anthropicModel: string }): LlmClient {
  if (cfg.llmProvider === "anthropic") {
    if (!cfg.anthropicApiKey) throw new Error("LLM_PROVIDER=anthropic requires ANTHROPIC_API_KEY");
    return new AnthropicLlm(new Anthropic({ apiKey: cfg.anthropicApiKey }), cfg.anthropicModel);
  }
  return new MockLlm();
}
