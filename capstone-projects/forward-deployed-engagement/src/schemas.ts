import { z } from "zod";

export const Platform = z.enum(["claude-api", "claude-platform-aws", "bedrock", "google-cloud-anthropic", "vertex", "foundry"]);
export type Platform = z.infer<typeof Platform>;

export const Brief = z.object({
  customer: z.string(),
  sponsor: z.string(),
  problem: z.string(),
  users: z.string(),
  baseline: z.record(z.string(), z.number()),
  constraints: z.object({
    platform: Platform,
    alternativePlatforms: z.array(Platform).default([]),
    piiPolicy: z.string(),
    permissions: z.string(),
    pilotDeadlineWeeks: z.number().int().positive(),
  }),
  requiredFeatures: z.array(z.string()).min(1),
});
export type Brief = z.infer<typeof Brief>;

const Score = z.number().int().min(1).max(5);
export const UseCase = z.object({
  id: z.string(),
  name: z.string(),
  scores: z.object({ value: Score, feasibility: Score, verifiability: Score, errorTolerance: Score, timeToValue: Score }),
  notes: z.string().default(""),
});
export type UseCase = z.infer<typeof UseCase>;

export const Metric = z.enum(["correctness", "citation_accuracy", "abstention", "pii_violations", "latency_p95_ms", "handle_time_change_pct"]);
export type Metric = z.infer<typeof Metric>;

export const Criterion = z.object({
  id: z.string(),
  metric: Metric,
  type: z.enum(["offline", "operational", "business"]),
  op: z.enum([">=", "<=", "<", ">"]),
  threshold: z.number(),
  measuredBy: z.string(),
  owner: z.string(),
});
export type Criterion = z.infer<typeof Criterion>;

/** "dev" questions may be used while tuning prompts/retrieval; "holdout" questions must not be (Book 13: freeze a test split). */
const GoldenBase = { id: z.string(), category: z.string(), user: z.string(), question: z.string(), split: z.enum(["dev", "holdout"]).default("dev") };
export const GoldenItem = z.discriminatedUnion("expected", [
  z.object({ ...GoldenBase, expected: z.literal("answer"), keywords: z.array(z.string()).min(1), source: z.string() }),
  z.object({ ...GoldenBase, expected: z.literal("abstain") }),
]);
export type GoldenItem = z.infer<typeof GoldenItem>;

export const User = z.object({ name: z.string(), groups: z.array(z.string()).min(1) });
export type User = z.infer<typeof User>;
