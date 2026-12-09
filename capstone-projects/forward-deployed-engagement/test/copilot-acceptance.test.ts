import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { Copilot } from "../src/copilot.js";
import type { Chunk } from "../src/data/ingest.js";
import { EgressBlockedError } from "../src/data/pii.js";
import { createEngagement } from "../src/engagement.js";
import { ABSTAIN_TEXT, EgressGuardedLlm, MockLlm, type LlmClient, type LlmRequest } from "../src/llm/llm.js";
import { acceptanceMarkdown, runbookMarkdown } from "../src/reports/report.js";
import { Bm25Index } from "../src/retrieval/bm25.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const cfg = loadConfig({}, ROOT);
const emea = { name: "EMEA agent", groups: ["support-all", "support-emea"] };
const apac = { name: "APAC agent", groups: ["support-all", "support-apac"] };

class RecordingLlm implements LlmClient {
  readonly name = "recording";
  prompts: LlmRequest[] = [];
  constructor(private readonly reply = "Answer [claims#filing-deadline] [invented#id]") {}
  async complete(req: LlmRequest) {
    this.prompts.push(req);
    return { text: this.reply, inputTokens: 1, outputTokens: 1 };
  }
}

describe("copilot", () => {
  const e = createEngagement(cfg);

  it("answers with a citation to the authoritative policy", async () => {
    const a = await e.copilot.ask("How many days does a shipper have to file a cargo damage claim?", emea);
    expect(a.abstained).toBe(false);
    expect(a.answer).toContain("21 days");
    expect(a.citations).toEqual(["claims#filing-deadline"]);
  });

  it("never retrieves another region's restricted policy", async () => {
    const a = await e.copilot.ask("When should EMEA agents escalate to the duty manager?", apac);
    expect(a.sources.some((s) => s.id.startsWith("escalation-emea"))).toBe(false);
    expect(a.abstained).toBe(true);
  });

  it("abstains on out-of-scope questions without calling the model", async () => {
    const llm = new RecordingLlm();
    const copilot = new Copilot(e.index, llm, { topK: 3, minRetrievalScore: 3 });
    const a = await copilot.ask("Which airline has the cheapest flights to Tokyo?", emea);
    expect(a).toMatchObject({ abstained: true, answer: ABSTAIN_TEXT });
    expect(llm.prompts).toHaveLength(0);
  });

  it("redacts PII that an agent pastes into the question before it leaves the network", async () => {
    const llm = new RecordingLlm();
    const copilot = new Copilot(e.index, new EgressGuardedLlm(llm), { topK: 3, minRetrievalScore: 1 });
    await copilot.ask("Customer ana.silva@example.com asks how many days to file a damage claim", emea);
    expect(llm.prompts[0]!.user).toContain("Customer [EMAIL] asks");
    expect(llm.prompts[0]!.user).not.toContain("ana.silva");
  });

  it("drops citations to documents that were not retrieved", async () => {
    const copilot = new Copilot(e.index, new RecordingLlm(), { topK: 3, minRetrievalScore: 1 });
    const a = await copilot.ask("How many days to file a damage claim?", emea);
    expect(a.citations).toEqual(["claims#filing-deadline"]);
  });

  it("the egress guard blocks a request if unredacted PII reaches the prompt", async () => {
    const leaky: Chunk = { id: "leak#1", docId: "leak", title: "Leaky export", section: "x", text: "Damage claim filed by bob@example.com within 21 days", allowedGroups: ["support-all"], kind: "policy" };
    const guarded = new EgressGuardedLlm(new MockLlm());
    const copilot = new Copilot(new Bm25Index([leaky]), guarded, { topK: 3, minRetrievalScore: 0 });
    await expect(copilot.ask("damage claim days", emea)).rejects.toBeInstanceOf(EgressBlockedError);
    expect(guarded.stats).toEqual({ requests: 1, blocked: 1 });
  });
});

describe("acceptance against the agreed success criteria", () => {
  it("meets every offline criterion with the mock model and reports the holdout split separately", async () => {
    const e = createEngagement(cfg);
    const r = await e.acceptance();
    expect(r.allOfflinePass).toBe(true);
    expect(r.metrics.pii_violations).toBe(0);
    expect(r.metrics.correctness).toBeGreaterThanOrEqual(0.85);
    expect(r.metrics.abstention).toBe(1);
    expect(r.criteria.find((c) => c.criterion.metric === "handle_time_change_pct")?.status).toBe("pending");
    expect(r.bySplit).toEqual([
      { split: "dev", total: 22, passed: 22 },
      { split: "holdout", total: 6, passed: 5 },
    ]);
    // The known holdout miss: a paraphrase lexical retrieval can't match (motivates embeddings, Book 06).
    const miss = r.items.find((i) => !i.pass)!;
    expect(miss.item.id).toBe("H04");
    expect(miss.diagnosis).toContain("abstained");
  });

  it("fails the run when a threshold isn't met", async () => {
    const e = createEngagement(cfg);
    e.engagement.criteria.find((c) => c.metric === "correctness")!.threshold = 1;
    const r = await e.acceptance();
    expect(r.allOfflinePass).toBe(false);
    expect(acceptanceMarkdown(r, "2026-12-09")).toMatch(/\| SC1 \| correctness \| >= 100% \| \d+% \| \*\*FAIL\*\*/);
  });

  it("generates a handoff runbook that matches the system state", async () => {
    const e = createEngagement(cfg);
    const md = runbookMarkdown(e.engagement, e.fit(), await e.acceptance(), e.ingestion, "claude-opus-5-5");
    expect(md).toContain("Model ID on target: claude-opus-5-5");
    expect(md).toContain("bedrock fits");
    expect(md).toContain("claims-2025 superseded by claims (archive it)");
    expect(md).toContain("EMAIL=7");
  });
});
