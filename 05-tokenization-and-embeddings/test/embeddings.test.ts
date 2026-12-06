import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createEmbedder, fnv1a, HashingEmbedder } from "../src/embedders.js";
import { cosine, dot, euclidean, norm, normalize, topK } from "../src/similarity.js";
import { TfidfVectorizer } from "../src/tfidf.js";

const items: { topic: string; text: string }[] = JSON.parse(fs.readFileSync(fileURLToPath(new URL("../data/sentences.json", import.meta.url)), "utf8"));

describe("similarity", () => {
  it("cosine/dot/euclidean basics", () => {
    expect(cosine([1, 0], [0, 1])).toBe(0);
    expect(cosine([1, 1], [2, 2])).toBeCloseTo(1);
    expect(euclidean([0, 0], [3, 4])).toBe(5);
    expect(() => dot([1], [1, 2])).toThrow(/dimension/);
  });
  it("after normalisation cosine equals dot and ‖a−b‖² = 2 − 2cos", () => {
    const a = normalize([3, 1, 2]);
    const b = normalize([1, 5, 1]);
    expect(norm(a)).toBeCloseTo(1);
    expect(dot(a, b)).toBeCloseTo(cosine(a, b));
    expect(euclidean(a, b) ** 2).toBeCloseTo(2 - 2 * cosine(a, b));
  });
});

describe("TF-IDF", () => {
  const tfidf = new TfidfVectorizer().fit(items.map((i) => i.text));
  it("matches exact keywords", () => {
    const docs = items.map((i) => tfidf.transform(i.text));
    expect(items[topK(tfidf.transform("postgres index"), docs, 1)[0]!.index]!.topic).toBe("db");
  });
  it("cannot match synonyms with no shared terms", () => {
    const v = tfidf.transform("undo");
    expect([...v].every((x) => x === 0)).toBe(true);
  });
});

describe("HashingEmbedder", () => {
  const e = new HashingEmbedder(512);
  it("is deterministic, normalised and has the configured size", async () => {
    const [a, b] = await e.embed(["deploy to production", "deploy to production"]);
    expect(a).toEqual(b);
    expect(a!.length).toBe(512);
    expect(norm(a!)).toBeCloseTo(1, 5);
  });
  it("shares sub-word signal between related word forms", () => {
    expect(cosine(e.embedOne("deployment"), e.embedOne("deploying"))).toBeGreaterThan(cosine(e.embedOne("deployment"), e.embedOne("password")));
  });
  it("retrieves same-topic sentences for lexically related queries", async () => {
    const vectors = await e.embed(items.map((i) => i.text));
    const [q] = await e.embed(["rollback production deployment"]);
    expect(items[topK(q!, vectors, 1)[0]!.index]!.topic).toBe("deploy");
  });
  it("validates configuration", () => {
    expect(() => new HashingEmbedder(3)).toThrow();
    expect(createEmbedder({}).name).toBe("hashing");
    expect(() => createEmbedder({ EMBEDDER: "nope" })).toThrow(/Unknown/);
    expect(fnv1a("a")).toBe(fnv1a("a"));
  });
});
