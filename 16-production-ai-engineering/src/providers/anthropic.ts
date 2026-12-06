import Anthropic from "@anthropic-ai/sdk";
import { ProviderError, type GatewayRequest, type Provider, type ProviderResponse } from "../core/types.js";

export class AnthropicProvider implements Provider {
  readonly name = "anthropic";
  // Gateway owns retries, so disable SDK retries to avoid multiplying attempts.
  constructor(private readonly client = new Anthropic({ maxRetries: 0 })) {}

  async complete(req: GatewayRequest, model: string, signal?: AbortSignal): Promise<ProviderResponse> {
    try {
      const res = await this.client.messages.create(
        { model, max_tokens: req.maxTokens ?? 4096, ...(req.system ? { system: req.system } : {}), messages: req.messages, output_config: { effort: "low" } },
        signal ? { signal } : {},
      );
      if (res.stop_reason === "refusal") throw new ProviderError("model declined the request", false, 422);
      const text = res.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("");
      return { text, model: res.model, inputTokens: res.usage.input_tokens, outputTokens: res.usage.output_tokens };
    } catch (e) {
      if (e instanceof ProviderError) throw e;
      if (e instanceof Anthropic.RateLimitError) throw new ProviderError("rate limited", true, 429);
      if (e instanceof Anthropic.APIError) throw new ProviderError(e.message, (e.status ?? 500) >= 500 || e.status === 408 || e.status === 409, e.status);
      throw new ProviderError(`network: ${String(e)}`, true);
    }
  }
}
