import { AnthropicProvider } from "./anthropic-provider.js";
import { MockProvider } from "./mock-provider.js";
import type { LlmProvider } from "./types.js";

/** Load .env if present (Node >= 21.7 built-in; no dotenv dependency). */
export function loadEnv(): void {
  try {
    process.loadEnvFile();
  } catch {
    // no .env file — defaults apply
  }
}

const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;

export function createProvider(env: NodeJS.ProcessEnv = process.env): LlmProvider {
  const kind = (env.LLM_PROVIDER ?? "mock").toLowerCase();
  if (kind === "mock") return new MockProvider();
  if (kind === "anthropic") {
    if (!env.ANTHROPIC_API_KEY) throw new Error("LLM_PROVIDER=anthropic requires ANTHROPIC_API_KEY (see .env.example)");
    const effort = (EFFORTS as readonly string[]).includes(env.ANTHROPIC_EFFORT ?? "") ? (env.ANTHROPIC_EFFORT as (typeof EFFORTS)[number]) : "low";
    return new AnthropicProvider({ apiKey: env.ANTHROPIC_API_KEY, model: env.ANTHROPIC_MODEL || "claude-opus-5-5", effort });
  }
  throw new Error(`Unknown LLM_PROVIDER "${kind}". Use "mock" or "anthropic".`);
}
