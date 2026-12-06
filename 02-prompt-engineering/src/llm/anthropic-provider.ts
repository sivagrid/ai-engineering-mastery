import Anthropic from "@anthropic-ai/sdk";
import { LlmError, type CompletionRequest, type CompletionResponse, type LlmProvider } from "./types.js";

export interface AnthropicProviderOptions {
  apiKey?: string;
  /** Default claude-opus-5-5. Use claude-haiku-5-5 for cheap, high-volume evals. */
  model?: string;
  effort?: "low" | "medium" | "high" | "xhigh" | "max";
  client?: Anthropic;
}

/**
 * Claude implementation of LlmProvider using the official SDK.
 * Notes verified against current docs (2026-12-06):
 *  - current models reject temperature/top_p/top_k and assistant prefill; steer with instructions + effort
 *  - thinking is adaptive by default on Opus 5.5; depth/cost is controlled with output_config.effort
 */
export class AnthropicProvider implements LlmProvider {
  readonly name = "anthropic";
  private readonly client: Anthropic;
  private readonly model: string;
  private readonly effort: NonNullable<AnthropicProviderOptions["effort"]>;

  constructor(opts: AnthropicProviderOptions = {}) {
    this.client = opts.client ?? new Anthropic(opts.apiKey ? { apiKey: opts.apiKey } : {});
    this.model = opts.model ?? "claude-opus-5-5";
    this.effort = opts.effort ?? "low";
  }

  async complete(request: CompletionRequest): Promise<CompletionResponse> {
    const started = Date.now();
    try {
      const response = await this.client.messages.create({
        model: this.model,
        max_tokens: request.maxTokens ?? 16000,
        ...(request.system ? { system: request.system } : {}),
        ...(request.stopSequences?.length ? { stop_sequences: request.stopSequences } : {}),
        output_config: { effort: this.effort },
        messages: request.messages,
      });
      const text = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("");
      const known = ["end_turn", "max_tokens", "stop_sequence", "refusal"] as const;
      const stopReason = (known as readonly string[]).includes(response.stop_reason ?? "")
        ? (response.stop_reason as (typeof known)[number])
        : "other";
      return {
        text,
        model: response.model,
        stopReason,
        usage: { inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens },
        latencyMs: Date.now() - started,
      };
    } catch (error) {
      if (error instanceof Anthropic.RateLimitError) throw new LlmError("Rate limited by Claude API", true, error);
      if (error instanceof Anthropic.AuthenticationError) throw new LlmError("Invalid or missing ANTHROPIC_API_KEY", false, error);
      if (error instanceof Anthropic.BadRequestError) throw new LlmError(`Bad request: ${error.message}`, false, error);
      if (error instanceof Anthropic.APIError) throw new LlmError(`Claude API error ${error.status}: ${error.message}`, (error.status ?? 500) >= 500, error);
      throw new LlmError(`Network or unknown error: ${String(error)}`, true, error);
    }
  }
}
