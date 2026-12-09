import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadConfig, loadEngagement } from "../src/config.js";
import { rankingMarkdown, rankUseCases } from "../src/discovery/scoring.js";
import { checkFit, fitMarkdown, modelIdFor } from "../src/platform/feature-fit.js";

const ENGAGEMENT = path.resolve(import.meta.dirname, "../engagement");
const { useCases, brief } = loadEngagement(ENGAGEMENT);

describe("use-case scoring", () => {
  const ranked = rankUseCases(useCases);

  it("ranks the copilot first and vetoes the infeasible candidate", () => {
    expect(ranked[0]).toMatchObject({ rank: 1, total: 23 });
    expect(ranked[0]!.useCase.id).toBe("copilot");
    const last = ranked.at(-1)!;
    expect(last.useCase.id).toBe("delay-prediction");
    expect(last.vetoed).toBe(true);
    expect(last.rank).toBeUndefined();
  });

  it("a vetoed candidate sorts after viable ones even with a higher total", () => {
    const r = rankUseCases([
      { id: "big", name: "Big but unverifiable", scores: { value: 5, feasibility: 5, verifiability: 1, errorTolerance: 5, timeToValue: 5 }, notes: "" },
      { id: "small", name: "Small", scores: { value: 2, feasibility: 2, verifiability: 2, errorTolerance: 2, timeToValue: 2 }, notes: "" },
    ]);
    expect(r.map((x) => x.useCase.id)).toEqual(["small", "big"]);
    expect(rankingMarkdown(r)).toContain("Veto: verifiability = 1");
  });
});

describe("platform feature fit", () => {
  it("the brief's design fits both AWS options", () => {
    expect(checkFit(brief.requiredFeatures, "claude-platform-aws").fits).toBe(true);
    expect(checkFit(brief.requiredFeatures, "bedrock").fits).toBe(true);
  });

  it("reports Message Batches and data residency as gaps on Bedrock (book exercise 3)", () => {
    const r = checkFit(["messages", "message_batches", "inference_geo"], "bedrock");
    expect(r.fits).toBe(false);
    expect(r.gaps).toEqual(["message_batches", "inference_geo"]);
    expect(checkFit(["message_batches", "inference_geo"], "claude-platform-aws").fits).toBe(true);
  });

  it("treats beta and partial support as caveats, and unknown features as not fitting", () => {
    const r = checkFit(["mcp_connector", "files_api", "telepathy"], "foundry");
    expect(r.caveats.map((c) => c.feature)).toEqual(["mcp_connector", "files_api"]);
    expect(r.unknown).toEqual(["telepathy"]);
    expect(r.fits).toBe(false);
  });

  it("formats model IDs per platform", () => {
    expect(modelIdFor("bedrock", "claude-opus-5-5")).toBe("anthropic.claude-opus-5-5");
    expect(modelIdFor("bedrock", "anthropic.claude-opus-5-5")).toBe("anthropic.claude-opus-5-5");
    expect(modelIdFor("claude-platform-aws", "claude-opus-5-5")).toBe("claude-opus-5-5");
    expect(modelIdFor("vertex", "claude-opus-5-5")).toBeNull();
    expect(fitMarkdown([checkFit(["message_batches"], "bedrock")], "claude-opus-5-5")).toContain("**Gaps (redesign needed):** message_batches");
  });
});

describe("configuration", () => {
  it("defaults to the offline mock provider", () => {
    expect(loadConfig({}).llmProvider).toBe("mock");
  });

  it("rejects invalid values with clear messages", () => {
    expect(() => loadConfig({ LLM_PROVIDER: "openai" })).toThrow(/LLM_PROVIDER/);
    expect(() => loadConfig({ RETRIEVAL_TOP_K: "many" })).toThrow(/RETRIEVAL_TOP_K/);
    expect(() => loadConfig({ TARGET_PLATFORM: "mainframe" })).toThrow();
  });

  it("reports which engagement file is invalid", () => {
    expect(() => loadEngagement(path.resolve(import.meta.dirname, "fixtures/does-not-exist"))).toThrow(/Cannot read .*brief\.json/);
  });
});
