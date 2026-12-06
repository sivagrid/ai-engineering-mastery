import { z } from "zod";
import { LlmGateway, type Route } from "./core/gateway.js";
import { AnthropicProvider } from "./providers/anthropic.js";
import { MockProvider, randomFailures } from "./providers/mock.js";

const Env = z.object({
  PROVIDERS: z.string().default("mock"),
  ANTHROPIC_API_KEY: z.string().optional(),
  PRIMARY_MODEL: z.string().default("claude-opus-5-5"),
  FALLBACK_MODEL: z.string().default("claude-haiku-5-5"),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(60),
  DAILY_TOKEN_QUOTA: z.coerce.number().int().positive().default(200_000),
  CACHE_TTL_SECONDS: z.coerce.number().int().nonnegative().default(300),
  GATEWAY_KEYS: z.string().default("dev-key-acme:acme"),
  MOCK_FAILURE_RATE: z.coerce.number().min(0).max(1).default(0),
  MOCK_LATENCY_MS: z.coerce.number().int().nonnegative().default(20),
});

export function parseKeys(spec: string): Map<string, string> {
  return new Map(spec.split(",").map((pair) => pair.trim().split(":") as [string, string]).filter(([k, t]) => k && t));
}

export function buildGateway(env: NodeJS.ProcessEnv = process.env): { gateway: LlmGateway; keys: Map<string, string> } {
  const cfg = Env.parse(env);
  const routes: Route[] = [];
  for (const p of cfg.PROVIDERS.split(",").map((s) => s.trim())) {
    if (p === "anthropic") {
      if (!cfg.ANTHROPIC_API_KEY) throw new Error("PROVIDERS includes anthropic but ANTHROPIC_API_KEY is not set");
      const provider = new AnthropicProvider();
      routes.push({ provider, model: cfg.PRIMARY_MODEL }, { provider, model: cfg.FALLBACK_MODEL });
    } else if (p === "mock") {
      routes.push({ provider: new MockProvider("mock", { latencyMs: cfg.MOCK_LATENCY_MS, fail: randomFailures(cfg.MOCK_FAILURE_RATE) }), model: "mock-1" });
    } else throw new Error(`Unknown provider "${p}"`);
  }
  const gateway = new LlmGateway({ routes, ratePerMinute: cfg.RATE_LIMIT_PER_MINUTE, dailyTokenQuota: cfg.DAILY_TOKEN_QUOTA, cacheTtlMs: cfg.CACHE_TTL_SECONDS * 1000 });
  return { gateway, keys: parseKeys(cfg.GATEWAY_KEYS) };
}
