/** USD per MTok (input, output). Verified 2026-12-06 — keep in config and re-check the pricing page. */
export const PRICES: Record<string, [number, number]> = {
  "claude-fable-5-2": [8, 40],
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
  "mock-1": [0, 0],
};
export function costUsd(model: string, input: number, output: number): number {
  const [i, o] = PRICES[model] ?? [0, 0];
  return (input * i + output * o) / 1_000_000;
}
