import { loadEngagement, type AppConfig } from "./config.js";
import { Copilot } from "./copilot.js";
import { ingest } from "./data/ingest.js";
import { runAcceptance } from "./evals/acceptance.js";
import { createLlm, EgressGuardedLlm, type LlmClient } from "./llm/llm.js";
import { checkFit } from "./platform/feature-fit.js";
import { Bm25Index } from "./retrieval/bm25.js";

/** Composition root: wires the engagement files, data, index, guarded model and copilot. */
export function createEngagement(cfg: AppConfig, llm: LlmClient = createLlm(cfg)) {
  const engagement = loadEngagement(cfg.engagementDir);
  const { chunks, report: ingestion } = ingest(cfg.dataDir);
  const index = new Bm25Index(chunks);
  const guarded = new EgressGuardedLlm(llm);
  const copilot = new Copilot(index, guarded, { topK: cfg.topK, minRetrievalScore: cfg.minRetrievalScore });
  const platforms = [engagement.brief.constraints.platform, ...engagement.brief.constraints.alternativePlatforms];

  return {
    engagement,
    ingestion,
    index,
    guarded,
    copilot,
    fit: () => platforms.map((p) => checkFit(engagement.brief.requiredFeatures, p)),
    acceptance: () =>
      runAcceptance({
        copilot,
        goldenSet: engagement.goldenSet,
        users: engagement.users,
        criteria: engagement.criteria,
        piiViolations: () => guarded.stats.blocked,
        llmName: guarded.name,
      }),
  };
}
