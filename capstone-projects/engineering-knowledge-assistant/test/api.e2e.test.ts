import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/api.module.js";

process.env.DOCS_DIR = path.resolve(import.meta.dirname, "../data/docs");
process.env.INDEX_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "eka-api-")), "index.json");
let app: INestApplication;
let base: string;
beforeAll(async () => {
  app = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication({ logger: false });
  await app.listen(0);
  base = await app.getUrl();
});
afterAll(async () => app.close());
const post = (p: string, body: unknown) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe("API (e2e)", () => {
  it("serves the chat UI and health", async () => {
    expect(await (await fetch(base + "/")).text()).toContain("Engineering Knowledge Assistant");
    expect(await (await fetch(base + "/health")).json()).toMatchObject({ status: "ok", documents: 7 });
  });
  it("chat keeps session context across turns", async () => {
    const first = await (await post("/chat", { message: "When are production deploys allowed?" })).json();
    expect(first.answer).toMatch(/Monday/);
    const second = await (await post("/chat", { sessionId: first.sessionId, message: "and what about Fridays?" })).json();
    expect(second.standaloneQuestion).toMatch(/production deploys/);
  });
  it("streams SSE events", async () => {
    const text = await (await fetch(`${base}/chat/stream?q=${encodeURIComponent("How quickly must leaked secrets be rotated?")}`)).text();
    expect(text).toMatch(/event: sources/);
    expect(text).toMatch(/event: token/);
    expect(text).toMatch(/event: done/);
  });
  it("uploads and removes a document", async () => {
    const md = "# Coffee policy\n\n## Machines\nThe espresso machine on floor 3 is descaled every Friday.";
    const res = await post("/documents", { filename: "coffee.md", contentBase64: Buffer.from(md).toString("base64") });
    expect(await res.json()).toMatchObject({ docId: "coffee" });
    expect((await (await post("/chat", { message: "When is the espresso machine descaled?" })).json()).answer).toMatch(/Friday/);
    expect((await fetch(base + "/documents/coffee", { method: "DELETE" })).status).toBe(200);
  });
  it("validates input", async () => {
    expect((await post("/documents", { filename: "evil.exe", contentBase64: "AA==" })).status).toBe(400);
    expect((await post("/chat", { message: "" })).status).toBe(400);
  });
});
