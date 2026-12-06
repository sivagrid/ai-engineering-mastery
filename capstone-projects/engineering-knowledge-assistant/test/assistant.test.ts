import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { KnowledgeAssistant, loadConfig, MockAnswerModel, type ChatEvent } from "../src/assistant.js";
import { chunkFile, docIdFor } from "../src/ingestion/loaders.js";

const docsDir = path.resolve(import.meta.dirname, "../data/docs");
const pdf = path.join(docsDir, "postmortem-2025-11-checkout.pdf");
let assistant: KnowledgeAssistant;

beforeAll(async () => {
  const indexFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "eka-")), "index.json");
  assistant = KnowledgeAssistant.create(loadConfig({ DOCS_DIR: docsDir, INDEX_FILE: indexFile }));
  await assistant.ingestDirectory();
});

describe("ingestion", () => {
  it("indexes Markdown and PDF documents", () => {
    const docs = assistant.listDocuments();
    expect(docs).toHaveLength(7);
    expect(docs.find((d) => d.docId === "postmortem-2025-11-checkout")).toMatchObject({ pages: 2 });
  });
  it("PDF chunks carry page numbers", async () => {
    const chunks = await chunkFile("p.pdf", fs.readFileSync(pdf), { size: 120, overlap: 20 });
    expect(new Set(chunks.map((c) => c.page))).toEqual(new Set([1, 2]));
    expect(chunks[0]!.section).toMatch(/page 1/);
  });
  it("rejects unsupported types and derives safe ids", async () => {
    await expect(chunkFile("x.docx", new Uint8Array(), { size: 100, overlap: 0 })).rejects.toThrow(/Unsupported/);
    expect(docIdFor("My Runbook (v2).md")).toBe("my-runbook-v2");
  });
  it("re-ingesting a file replaces its chunks (idempotent)", async () => {
    const before = assistant.stats().chunks;
    await assistant.ingestFile("security-policy.md", fs.readFileSync(path.join(docsDir, "security-policy.md")));
    expect(assistant.stats().chunks).toBe(before);
  });
});

describe("answers", () => {
  it("answers from a PDF with a page-level citation", async () => {
    const r = await assistant.ask("Why did the canary not catch the checkout outage?");
    expect(r.answer).toMatch(/10 minutes/);
    expect(r.citations[0]).toMatchObject({ docId: "postmortem-2025-11-checkout", page: 2 });
    expect(r.grounding.grounded).toBe(true);
  });
  it("abstains when the knowledge base has no answer", async () => {
    expect((await assistant.ask("What is the office wifi password?")).grounding.abstained).toBe(true);
  });
  it("condenses follow-up questions using chat history", async () => {
    const model = new MockAnswerModel();
    const q = await model.condense("and what about on Fridays?", [{ role: "user", content: "When are production deploys allowed?" }]);
    expect(q).toMatch(/production deploys/);
    expect(await model.condense("How do I rotate API keys?", [{ role: "user", content: "x" }])).toBe("How do I rotate API keys?");
  });
  it("streams events in order: query → sources → tokens → done", async () => {
    const types: ChatEvent["type"][] = [];
    for await (const e of assistant.chat("How many requests per minute does the public API allow?")) types.push(e.type);
    expect(types[0]).toBe("query");
    expect(types[1]).toBe("sources");
    expect(types.filter((t) => t === "token").length).toBeGreaterThan(3);
    expect(types.at(-1)).toBe("done");
  });
});

describe("persistence and removal", () => {
  it("saves and reloads the index", async () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "eka-")), "idx.json");
    assistant.save(file);
    const fresh = KnowledgeAssistant.create(loadConfig({ DOCS_DIR: docsDir, INDEX_FILE: file }));
    expect(await fresh.load()).toBe(true);
    expect(fresh.stats()).toEqual(assistant.stats());
  });
  it("removes documents", async () => {
    const a = KnowledgeAssistant.create(loadConfig({ DOCS_DIR: docsDir }));
    await a.ingestDirectory();
    expect(await a.removeDocument("oncall-handbook")).toBe(true);
    expect(a.listDocuments().some((d) => d.docId === "oncall-handbook")).toBe(false);
  });
});
