import { FakeListChatModel } from "@langchain/core/utils/testing";
import { FakeToolCallingModel } from "langchain";
import { describe, expect, it } from "vitest";
import { createOpsAgent, errorBudget, lookupService } from "../src/agent.js";
import { analysisChain, summaryChain, summaryPrompt } from "../src/chains/basic.js";
import { incidentExtractor } from "../src/chains/structured.js";
import { createChatModel } from "../src/model.js";
import { HashingEmbeddings, InMemoryRetriever, ragChain } from "../src/retrieval.js";

const docs = [
  { text: "Rollbacks redeploy the last good image and take about four minutes.", source: "deploy.md" },
  { text: "Leaked secrets must be rotated within one hour.", source: "security.md" },
  { text: "The primary on-call acknowledges pages within five minutes.", source: "oncall.md" },
];

describe("prompts and LCEL", () => {
  it("formats chat prompts with variables", async () => {
    const msgs = await summaryPrompt.formatMessages({ audience: "CTO", maxWords: "20", text: "hello" });
    expect(msgs[0]!.content).toContain("CTO");
    expect(msgs[1]!.content).toBe("hello");
  });
  it("pipes prompt -> model -> parser into a string", async () => {
    const out = await summaryChain(new FakeListChatModel({ responses: ["Ship the fix Monday."] })).invoke({ audience: "CTO", maxWords: "10", text: "long text" });
    expect(out).toBe("Ship the fix Monday.");
  });
  it("supports batch", async () => {
    const chain = summaryChain(new FakeListChatModel({ responses: ["a", "b"] }));
    expect(await chain.batch([{ audience: "x", maxWords: "1", text: "1" }, { audience: "x", maxWords: "1", text: "2" }])).toEqual(["a", "b"]);
  });
  it("RunnableParallel combines branches", async () => {
    const r = await analysisChain(new FakeListChatModel({ responses: ["short"] })).invoke({ text: "one two three" });
    expect(r).toMatchObject({ summary: "short", stats: { words: 3 }, original: { text: "one two three" } });
  });
  it("streams chunks", async () => {
    const chunks: string[] = [];
    for await (const c of await summaryChain(new FakeListChatModel({ responses: ["streamed answer"] })).stream({ audience: "x", maxWords: "5", text: "t" })) chunks.push(c);
    expect(chunks.join("")).toBe("streamed answer");
    expect(chunks.length).toBeGreaterThan(1);
  });
});

describe("structured output", () => {
  it("parses and validates JSON (including fenced JSON)", async () => {
    const json = '```json\n{"service":"payments","severity":"SEV1","summary":"Checkout down","customerImpact":true}\n```';
    const r = await incidentExtractor(new FakeListChatModel({ responses: [json] })).invoke({ report: "..." });
    expect(r).toEqual({ service: "payments", severity: "SEV1", summary: "Checkout down", customerImpact: true });
  });
  it("rejects schema violations", async () => {
    const bad = '{"service":"x","severity":"SEV9","summary":"s","customerImpact":true}';
    await expect(incidentExtractor(new FakeListChatModel({ responses: [bad] })).invoke({ report: "..." })).rejects.toThrow(/severity/);
  });
});

describe("retrieval", () => {
  it("custom retriever returns the most relevant documents", async () => {
    const retriever = await InMemoryRetriever.fromTexts(docs, new HashingEmbeddings(), 1);
    const [top] = await retriever.invoke("how fast must secrets be rotated");
    expect(top!.metadata.source).toBe("security.md");
  });
  it("RAG chain injects retrieved context into the prompt", async () => {
    const retriever = await InMemoryRetriever.fromTexts(docs, new HashingEmbeddings(), 1);
    const model = new FakeListChatModel({ responses: ["About four minutes [1]."] });
    let seen = "";
    const answer = await ragChain(retriever, model).invoke("how long does a rollback take", {
      callbacks: [{ handleChatModelStart: (_llm, messages) => { seen = JSON.stringify(messages); } }],
    });
    expect(answer).toBe("About four minutes [1].");
    expect(seen).toContain("four minutes");
  });
});

describe("tools and agents", () => {
  it("tools validate input and run", async () => {
    expect(await lookupService.invoke({ service: "payments" })).toContain("team-billing");
    expect(JSON.parse(await errorBudget.invoke({ slo: 99.9, errorRatePct: 0.05 }))).toMatchObject({ budgetPct: 0.1, remainingPct: 0.05 });
    await expect(errorBudget.invoke({ slo: 120, errorRatePct: 1 } as never)).rejects.toThrow();
  });
  it("createAgent executes the tool calls the model requests and returns the final answer", async () => {
    const model = new FakeToolCallingModel({ toolCalls: [[{ name: "lookup_service_owner", args: { service: "payments" }, id: "1" }], []] });
    const agent = createOpsAgent(model);
    const result = await agent.invoke({ messages: [{ role: "user", content: "Who owns payments?" }] });
    const toolMsg = result.messages.find((m) => m.getType() === "tool");
    expect(String(toolMsg?.content)).toContain("team-billing");
  });
  it("model factory defaults to the offline fake and validates live config", () => {
    expect(createChatModel(["x"], {})).toBeInstanceOf(FakeListChatModel);
    expect(() => createChatModel([], { LLM_PROVIDER: "anthropic" })).toThrow(/ANTHROPIC_API_KEY/);
  });
});
