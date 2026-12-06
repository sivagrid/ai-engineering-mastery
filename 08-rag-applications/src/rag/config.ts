import { z } from "zod";

const ConfigSchema = z.object({
  DOCS_DIR: z.string().default("./data/docs"),
  CHUNK_STRATEGY: z.enum(["fixed", "recursive", "markdown"]).default("markdown"),
  CHUNK_SIZE: z.coerce.number().int().min(20).max(2000).default(120),
  CHUNK_OVERLAP: z.coerce.number().int().min(0).default(20),
  TOP_K: z.coerce.number().int().min(1).max(20).default(4),
  LLM_PROVIDER: z.enum(["mock", "anthropic"]).default("mock"),
  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL: z.string().default("claude-opus-5-5"),
  ANTHROPIC_EFFORT: z.enum(["low", "medium", "high", "xhigh", "max"]).default("low"),
  EMBEDDER: z.enum(["hashing", "transformers"]).default("hashing"),
});
export type RagConfig = z.infer<typeof ConfigSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): RagConfig {
  const parsed = ConfigSchema.safeParse(env);
  if (!parsed.success) throw new Error(`Invalid configuration: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
  if (parsed.data.LLM_PROVIDER === "anthropic" && !parsed.data.ANTHROPIC_API_KEY) throw new Error("LLM_PROVIDER=anthropic requires ANTHROPIC_API_KEY");
  if (parsed.data.CHUNK_OVERLAP >= parsed.data.CHUNK_SIZE) throw new Error("CHUNK_OVERLAP must be smaller than CHUNK_SIZE");
  return parsed.data;
}
