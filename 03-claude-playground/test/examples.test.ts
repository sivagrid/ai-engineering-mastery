import Anthropic from "@anthropic-ai/sdk";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { createClient } from "../src/lib/client.js";
import { estimateCostUsd } from "../src/lib/pricing.js";
import { createMockApi } from "../src/mock/mock-api.js";
import * as basic from "../src/examples/01-basic-message.js";
import * as streaming from "../src/examples/02-streaming.js";
import * as toolUse from "../src/examples/03-tool-use.js";
import * as toolRunner from "../src/examples/04-tool-runner.js";
import * as structured from "../src/examples/05-structured-output.js";
import * as caching from "../src/examples/06-prompt-caching.js";
import * as tokens from "../src/examples/07-token-counting.js";
import * as docs from "../src/examples/08-documents-citations.js";
import * as errors from "../src/examples/09-errors-retries.js";

beforeAll(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
});

const mockClient = (opts = {}) => {
  const api = createMockApi(opts);
  return { api, client: new Anthropic({ apiKey: "test", fetch: api.fetch, maxRetries: 2 }) };
};

describe("examples run end-to-end against the mock API", () => {
  it("01 basic message sends model, system and effort", async () => {
    const { api, client } = mockClient();
    const r = await basic.run(client);
    expect(r.stopReason).toBe("end_turn");
    const body = api.requests[0]!.body;
    expect(body.model).toBe("claude-opus-5-5");
    expect(body.output_config).toEqual({ effort: "low" });
    const headers = api.requests[0]!.headers;
    // The SDK sets credentials and the API version header for you.
    expect(headers["x-api-key"] ?? headers["authorization"]).toContain("test");
    expect(headers["anthropic-version"]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("02 streaming yields multiple deltas and a final message", async () => {
    const r = await streaming.run(createClient());
    expect(r.chunks).toBeGreaterThan(1);
    expect(r.final.stop_reason).toBe("end_turn");
  });

  it("03 tool loop executes the tool and returns results in one user message", async () => {
    const { api, client } = mockClient();
    const r = await toolUse.run(client);
    expect(r.trace[0]).toMatch(/get_weather.*Berlin/);
    expect(r.turns).toBe(2);
    const second = api.requests[1]!.body.messages.at(-1);
    expect(second.role).toBe("user");
    expect(second.content[0].type).toBe("tool_result");
    expect(api.requests[0]!.body.tools[0].strict).toBe(true);
  });

  it("03 executeTool reports errors with is_error semantics", () => {
    expect(toolUse.executeTool("get_weather", { location: "Atlantis", unit: "celsius" }).isError).toBe(true);
    expect(JSON.parse(toolUse.executeTool("get_weather", { location: "Paris", unit: "fahrenheit" }).content).temperature).toBe(52);
  });

  it("04 tool runner calls the zod tool", async () => {
    const r = await toolRunner.run(createClient());
    expect(r.calls).toEqual(["(1234 + 5678) * 3"]);
    expect(r.text).toContain("20736");
  });

  it("05 structured output is parsed and schema-valid", async () => {
    const { api, client } = mockClient();
    const report = await structured.run(client);
    expect(structured.BugReport.safeParse(report).success).toBe(true);
    expect(api.requests[0]!.body.output_config.format.type).toBe("json_schema");
  });

  it("06 second call with identical prefix reads from cache and is cheaper", async () => {
    const [first, second] = await caching.run(createClient());
    expect(first!.cache_creation_input_tokens).toBeGreaterThan(1000);
    expect(second!.cache_read_input_tokens).toBeGreaterThan(1000);
    expect(estimateCostUsd("claude-opus-5-5", second!)).toBeLessThan(estimateCostUsd("claude-opus-5-5", first!));
  });

  it("07 token counting hits the count_tokens endpoint", async () => {
    const { api, client } = mockClient();
    const r = await tokens.run(client);
    expect(r.inputTokens).toBeGreaterThan(0);
    expect(api.requests[0]!.path).toBe("/v1/messages/count_tokens");
  });

  it("08 document citations are returned", async () => {
    const r = await docs.run(createClient());
    expect(r.cited[0]).toMatch(/30 days/);
  });

  it("09 legacy parameters are rejected with BadRequestError, modern request succeeds", async () => {
    const outcomes = await errors.run(createClient());
    expect(outcomes[0]).toMatch(/temperature: 400/);
    expect(outcomes[1]).toMatch(/budget_tokens: 400/);
    expect(outcomes[2]).toBe("adaptive: ok");
  });
});

describe("SDK behaviour exercised through the mock", () => {
  it("retries a 429 then succeeds (SDK built-in retry honouring retry-after)", async () => {
    const { api, client } = mockClient({
      responder: (_b: unknown, ctx: { callIndex: number }) => (ctx.callIndex === 0 ? { status: 429, type: "rate_limit_error", message: "slow down", headers: { "retry-after": "0" } } : undefined),
    });
    const r = await client.messages.create({ model: "claude-opus-5-5", max_tokens: 10, messages: [{ role: "user", content: "hi" }] });
    expect(r.type).toBe("message");
    expect(api.requests).toHaveLength(2);
  });

  it("surfaces RateLimitError after retries are exhausted", async () => {
    const { client } = mockClient({ responder: () => ({ status: 429, type: "rate_limit_error", message: "slow down", headers: { "retry-after": "0" } }) });
    await expect(client.messages.create({ model: "claude-opus-5-5", max_tokens: 10, messages: [{ role: "user", content: "hi" }] })).rejects.toBeInstanceOf(Anthropic.RateLimitError);
  });

  it("does not retry 400s", async () => {
    const { api, client } = mockClient();
    await expect(client.messages.create({ model: "x", max_tokens: 10, messages: [{ role: "assistant", content: "hi" }] })).rejects.toBeInstanceOf(Anthropic.BadRequestError);
    expect(api.requests).toHaveLength(1);
  });

  it("createClient validates live configuration", () => {
    expect(() => createClient({}, { LLM_PROVIDER: "anthropic" })).toThrow(/ANTHROPIC_API_KEY/);
    expect(createClient({}, {})).toBeInstanceOf(Anthropic);
  });

  it("pricing rejects unknown models", () => {
    expect(() => estimateCostUsd("gpt-x", { input_tokens: 1, output_tokens: 1 })).toThrow(/No price/);
  });
});
