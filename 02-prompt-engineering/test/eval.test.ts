import { describe, expect, it } from "vitest";
import { loadExamplePool, loadTicketCases } from "../src/eval/datasets.js";
import { checks, compareReports, runEval } from "../src/eval/harness.js";
import { createProvider } from "../src/llm/factory.js";
import { MockProvider } from "../src/llm/mock-provider.js";
import { classifyBare, classifyDescribed, classifyFewShot } from "../src/templates/library.js";

describe("eval harness", () => {
  const cases = loadTicketCases();
  const provider = new MockProvider();

  it("label definitions beat bare labels on the ticket dataset", async () => {
    const bare = await runEval(provider, classifyBare, cases);
    const described = await runEval(provider, classifyDescribed, cases);
    expect(described.passRate).toBeGreaterThan(bare.passRate);
    expect(described.passRate).toBeGreaterThanOrEqual(0.9);
    const diff = compareReports(bare, described);
    expect(diff.regressed).toEqual([]);
    expect(diff.fixed.length).toBeGreaterThan(5);
  });

  it("few-shot prompts cost more input tokens", async () => {
    const described = await runEval(provider, classifyDescribed, cases);
    const fewShot = await runEval(provider, classifyFewShot(loadExamplePool(), 3), cases);
    expect(fewShot.inputTokens).toBeGreaterThan(described.inputTokens);
  });

  it("records provider errors as failed cases instead of crashing", async () => {
    const failing = new MockProvider(() => { throw new Error("boom"); });
    const r = await runEval(failing, classifyDescribed, cases.slice(0, 2));
    expect(r.passRate).toBe(0);
    expect(r.results[0]!.reasons[0]).toMatch(/boom/);
  });

  it("provides reusable checks", () => {
    expect(checks.maxWords(3)("one two three four", undefined).pass).toBe(false);
    expect(checks.matches(/^\{/)('{"a":1}', undefined).pass).toBe(true);
    expect(checks.equalsExpected(" Billing.", "billing").pass).toBe(true);
  });

  it("factory defaults to mock and validates config", () => {
    expect(createProvider({}).name).toBe("mock");
    expect(() => createProvider({ LLM_PROVIDER: "anthropic" })).toThrow(/ANTHROPIC_API_KEY/);
    expect(() => createProvider({ LLM_PROVIDER: "x" })).toThrow(/Unknown/);
  });
});
