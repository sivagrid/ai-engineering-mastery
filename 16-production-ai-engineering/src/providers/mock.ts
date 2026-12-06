import { ProviderError, type GatewayRequest, type Provider, type ProviderResponse } from "../core/types.js";

/** Deterministic provider for tests and resilience demos: configurable latency and failure pattern. */
export class MockProvider implements Provider {
  calls = 0;
  constructor(
    readonly name = "mock",
    private readonly opts: { latencyMs?: number; fail?: (call: number) => ProviderError | undefined; reply?: (req: GatewayRequest) => string } = {},
  ) {}
  async complete(req: GatewayRequest, model: string, signal?: AbortSignal): Promise<ProviderResponse> {
    this.calls++;
    const error = this.opts.fail?.(this.calls);
    if (this.opts.latencyMs) {
      await new Promise<void>((resolve, reject) => {
        const t = setTimeout(resolve, this.opts.latencyMs);
        signal?.addEventListener("abort", () => (clearTimeout(t), reject(new ProviderError("aborted", true, 504))));
      });
    }
    if (error) throw error;
    const last = req.messages.at(-1)?.content ?? "";
    const text = this.opts.reply?.(req) ?? `(${this.name}) Answer to: ${last.slice(0, 120)}`;
    return { text, model: this.name === "mock" ? "mock-1" : model, inputTokens: Math.ceil(JSON.stringify(req).length / 4), outputTokens: Math.ceil(text.length / 4) };
  }
}

export function randomFailures(rate: number) {
  return () => (Math.random() < rate ? new ProviderError("simulated 529 overloaded", true, 529) : undefined);
}
