/**
 * USD per million tokens. Source: platform.claude.com pricing (cached table, verified 2026-12-06).
 * Prices change — re-check https://platform.claude.com/docs/en/about-claude/pricing before relying on them.
 * Cache writes (5-minute TTL) cost ~1.25x input; cache reads ~0.1x input.
 */
export const PRICES: Record<string, { input: number; output: number }> = {
  "claude-fable-5-2": { input: 8, output: 40 },
  "claude-opus-5-5": { input: 4, output: 20 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-haiku-4-5": { input: 1, output: 5 },
};

export interface UsageLike {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
}

export function estimateCostUsd(model: string, usage: UsageLike): number {
  const p = PRICES[model];
  if (!p) throw new Error(`No price for model "${model}". Add it to src/lib/pricing.ts`);
  const write = usage.cache_creation_input_tokens ?? 0;
  const read = usage.cache_read_input_tokens ?? 0;
  return (usage.input_tokens * p.input + write * p.input * 1.25 + read * p.input * 0.1 + usage.output_tokens * p.output) / 1_000_000;
}
