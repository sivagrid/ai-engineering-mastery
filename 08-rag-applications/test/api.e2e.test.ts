import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RagModule } from "../src/rag/rag.module.js";

let app: INestApplication;
let base: string;
beforeAll(async () => {
  app = (await Test.createTestingModule({ imports: [RagModule] }).compile()).createNestApplication({ logger: false });
  await app.listen(0);
  base = await app.getUrl();
});
afterAll(async () => app.close());

const post = (path: string, body: unknown) => fetch(`${base}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe("RAG API (e2e)", () => {
  it("GET /health reports the index", async () => {
    expect(await (await fetch(`${base}/health`)).json()).toMatchObject({ status: "ok", documents: 6, strategy: "markdown", llm: "mock" });
  });
  it("POST /ask returns a cited, grounded answer", async () => {
    const res = await post("/ask", { question: "How many requests per minute does the public API allow?" });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.answer).toContain("100");
    expect(body.citations[0]).toMatchObject({ docId: "api-guidelines" });
    expect(body.grounding.grounded).toBe(true);
    expect(body.retrieved.length).toBeGreaterThan(0);
  });
  it("POST /ask validates the body", async () => {
    expect((await post("/ask", { question: "" })).status).toBe(400);
    expect((await post("/ask", { question: "valid question", k: 99 })).status).toBe(400);
  });
  it("GET /chunks filters by document", async () => {
    const chunks = await (await fetch(`${base}/chunks?docId=oncall-handbook`)).json();
    expect(chunks.length).toBeGreaterThan(0);
    expect(chunks.every((c: { docId: string }) => c.docId === "oncall-handbook")).toBe(true);
  });
});
