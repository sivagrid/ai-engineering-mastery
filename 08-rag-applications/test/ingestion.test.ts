import path from "node:path";
import { describe, expect, it } from "vitest";
import { chunkDocument, embeddingText, fixedChunks, markdownChunks, recursiveChunks, type SourceDocument } from "../src/ingestion/chunking.js";
import { loadDirectory, parseFrontmatter } from "../src/ingestion/loader.js";

const doc: SourceDocument = {
  id: "guide",
  title: "Guide",
  metadata: {},
  text: "# Guide\n\n## Alpha\nOne two three four five. Six seven eight nine ten.\n\n## Beta\n### Deep\nEleven twelve thirteen.",
};

describe("loader", () => {
  it("parses frontmatter", () => {
    expect(parseFrontmatter("---\ntitle: X\nowner: y\n---\nbody")).toEqual({ meta: { title: "X", owner: "y" }, body: "body" });
    expect(parseFrontmatter("no frontmatter").meta).toEqual({});
  });
  it("loads the sample knowledge base", () => {
    const docs = loadDirectory(path.resolve(import.meta.dirname, "../data/docs"));
    expect(docs).toHaveLength(6);
    expect(docs.find((d) => d.id === "deployment-guide")!.title).toBe("Deployment Guide");
  });
  it("fails clearly for a missing directory", () => {
    expect(() => loadDirectory("does/not/exist")).toThrow(/not found/);
  });
});

describe("chunking", () => {
  it("fixed chunks respect size and overlap", () => {
    const chunks = fixedChunks(doc, { size: 6, overlap: 2 });
    expect(chunks.every((c) => c.text.split(" ").length <= 6)).toBe(true);
    expect(chunks[1]!.text.startsWith(chunks[0]!.text.split(" ").slice(-2).join(" "))).toBe(true);
    expect(() => fixedChunks(doc, { size: 5, overlap: 5 })).toThrow(/overlap/);
  });
  it("recursive chunks keep sentences together when they fit", () => {
    const chunks = recursiveChunks(doc, { size: 10, overlap: 0 });
    expect(chunks.some((c) => c.text.includes("One two three four five."))).toBe(true);
  });
  it("markdown chunks follow sections and carry the heading path", () => {
    const chunks = markdownChunks(doc, { size: 100, overlap: 0 });
    expect(chunks.map((c) => c.section)).toEqual(["Guide > Alpha", "Guide > Beta > Deep"]);
    expect(embeddingText(chunks[1]!)).toMatch(/^Guide > Beta > Deep\nEleven/);
  });
  it("assigns stable ids", () => {
    expect(chunkDocument(doc, "markdown", { size: 100, overlap: 0 }).map((c) => c.id)).toEqual(["guide#0", "guide#1"]);
  });
});
