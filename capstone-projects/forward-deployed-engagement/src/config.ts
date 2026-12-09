import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { Brief, Criterion, GoldenItem, Platform, UseCase, User } from "./schemas.js";

export interface AppConfig {
  llmProvider: "mock" | "anthropic";
  anthropicApiKey?: string;
  anthropicModel: string;
  targetPlatform: Platform;
  engagementDir: string;
  dataDir: string;
  runsDir: string;
  topK: number;
  minRetrievalScore: number;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env, root = process.cwd()): AppConfig {
  const provider = env.LLM_PROVIDER ?? "mock";
  if (provider !== "mock" && provider !== "anthropic") throw new Error(`LLM_PROVIDER must be "mock" or "anthropic", got "${provider}"`);
  const num = (name: string, fallback: number) => {
    const raw = env[name];
    if (raw === undefined || raw === "") return fallback;
    const n = Number(raw);
    if (!Number.isFinite(n)) throw new Error(`${name} must be a number, got "${raw}"`);
    return n;
  };
  return {
    llmProvider: provider,
    ...(env.ANTHROPIC_API_KEY ? { anthropicApiKey: env.ANTHROPIC_API_KEY } : {}),
    anthropicModel: env.ANTHROPIC_MODEL || "claude-opus-5-5",
    targetPlatform: Platform.parse(env.TARGET_PLATFORM || "claude-platform-aws"),
    engagementDir: path.resolve(root, env.ENGAGEMENT_DIR ?? "engagement"),
    dataDir: path.resolve(root, env.DATA_DIR ?? "data"),
    runsDir: path.resolve(root, env.RUNS_DIR ?? "runs"),
    topK: num("RETRIEVAL_TOP_K", 3),
    minRetrievalScore: num("MIN_RETRIEVAL_SCORE", 3),
  };
}

function readJson<T>(file: string, schema: z.ZodType<T>): T {
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    throw new Error(`Cannot read ${file}: ${(e as Error).message}`);
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new Error(`Invalid ${path.basename(file)}: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
  return parsed.data;
}

/** Everything the customer and the FDE agreed on, loaded and validated. */
export function loadEngagement(dir: string) {
  return {
    brief: readJson(path.join(dir, "brief.json"), Brief),
    useCases: readJson(path.join(dir, "use-cases.json"), z.array(UseCase)),
    criteria: readJson(path.join(dir, "success-criteria.json"), z.array(Criterion)),
    goldenSet: readJson(path.join(dir, "golden-set.json"), z.array(GoldenItem)),
    users: readJson(path.join(dir, "users.json"), z.record(z.string(), User)),
  };
}
export type Engagement = ReturnType<typeof loadEngagement>;
