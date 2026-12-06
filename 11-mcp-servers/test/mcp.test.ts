import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { kbDir } from "../src/config.js";
import { createHttpApp, listen } from "../src/http.js";
import { KnowledgeBase } from "../src/kb.js";
import { createKbServer } from "../src/server.js";

type TextContent = { type: "text"; text: string };
const text = (r: unknown) => (r as { content: TextContent[] }).content[0]!.text;

let kb: KnowledgeBase;
let client: Client;

beforeAll(async () => {
  kb = new KnowledgeBase(kbDir());
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await createKbServer(kb).connect(serverTransport);
  client = new Client({ name: "test-client", version: "1.0.0" });
  await client.connect(clientTransport);
});
afterAll(async () => client.close());

describe("KnowledgeBase", () => {
  it("loads documents and searches them", () => {
    expect(kb.list()).toHaveLength(6);
    expect(kb.search("rollback build number")[0]!.id).toBe("deployment-guide");
  });
  it("rejects unsafe ids", () => {
    expect(() => kb.get("../../etc/passwd")).toThrow(/Invalid document id/);
  });
});

describe("MCP server over in-memory transport", () => {
  it("negotiates and advertises tools, resources and prompts", async () => {
    expect(client.getServerVersion()).toMatchObject({ name: "engineering-kb" });
    expect((await client.listTools()).tools.map((t) => t.name).sort()).toEqual(["create_ticket", "get_document", "search_docs"]);
    expect((await client.listPrompts()).prompts.map((p) => p.name).sort()).toEqual(["answer_with_citations", "incident_summary"]);
  });

  it("tools carry JSON Schemas and annotations", async () => {
    const search = (await client.listTools()).tools.find((t) => t.name === "search_docs")!;
    expect(search.inputSchema.properties).toHaveProperty("query");
    expect(search.annotations?.readOnlyHint).toBe(true);
    expect(search.outputSchema).toBeDefined();
  });

  it("search_docs returns text and structured content", async () => {
    const r = await client.callTool({ name: "search_docs", arguments: { query: "rotate leaked secrets" } });
    expect(text(r)).toContain("kb://docs/security-policy");
    expect((r.structuredContent as { hits: { id: string }[] }).hits[0]!.id).toBe("security-policy");
  });

  it("invalid tool arguments are rejected by schema validation", async () => {
    const r = await client.callTool({ name: "search_docs", arguments: { query: "x" } });
    expect(r.isError).toBe(true);
  });

  it("get_document reports errors as tool results (isError) instead of crashing", async () => {
    const r = await client.callTool({ name: "get_document", arguments: { id: "nope" } });
    expect(r.isError).toBe(true);
    expect(text(r)).toMatch(/search_docs/);
    const bad = await client.callTool({ name: "get_document", arguments: { id: "../secret" } });
    expect(bad.isError).toBe(true);
  });

  it("create_ticket has side effects", async () => {
    const r = await client.callTool({ name: "create_ticket", arguments: { title: "Document the canary thresholds", severity: "low", description: "Canary abort criteria are not in the runbook." } });
    expect(text(r)).toMatch(/^Created TCK-/);
    expect(kb.tickets.length).toBeGreaterThan(0);
  });

  it("serves static and templated resources", async () => {
    const index = await client.readResource({ uri: "kb://index" });
    expect((index.contents[0] as { text: string }).text).toContain("kb://docs/oncall-handbook");
    const listed = await client.listResources();
    expect(listed.resources.map((r) => r.uri)).toContain("kb://docs/api-guidelines");
    const doc = await client.readResource({ uri: "kb://docs/api-guidelines" });
    expect((doc.contents[0] as { text: string }).text).toContain("cursor-based pagination");
  });

  it("renders prompts with arguments and embedded resources", async () => {
    const p = await client.getPrompt({ name: "answer_with_citations", arguments: { question: "When can we deploy?" } });
    expect(JSON.stringify(p.messages)).toContain("When can we deploy?");
    const s = await client.getPrompt({ name: "incident_summary", arguments: { notes: "checkout down" } });
    expect(s.messages[0]!.content.type).toBe("resource");
  });
});

describe("Streamable HTTP transport", () => {
  let server: Server;
  let url: URL;
  beforeAll(async () => {
    server = await listen(createHttpApp(kb, "test-token"), 0);
    const addr = server.address() as { port: number };
    url = new URL(`http://127.0.0.1:${addr.port}/mcp`);
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  it("works end-to-end with a bearer token", async () => {
    const c = new Client({ name: "http-test", version: "1.0.0" });
    await c.connect(new StreamableHTTPClientTransport(url, { requestInit: { headers: { Authorization: "Bearer test-token" } } }));
    const r = await c.callTool({ name: "search_docs", arguments: { query: "postmortem deadline" } });
    expect(text(r)).toContain("incident-response");
    await c.close();
  });

  it("rejects requests without the token", async () => {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) });
    expect(res.status).toBe(401);
  });
});
