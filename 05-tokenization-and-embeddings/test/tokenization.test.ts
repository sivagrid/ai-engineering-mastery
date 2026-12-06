import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { decode, encode, EOW, preTokenize, trainBpe, Vocabulary } from "../src/bpe.js";

const corpus = fs.readFileSync(fileURLToPath(new URL("../data/corpus.txt", import.meta.url)), "utf8");

describe("BPE", () => {
  it("pre-tokenizes into words and punctuation", () => {
    expect(preTokenize("Hello, world!")).toEqual(["hello", ",", "world", "!"]);
  });
  it("with zero merges encodes to characters + end-of-word", () => {
    expect(encode(trainBpe(corpus, 0), "ab")).toEqual(["a", "b", EOW]);
  });
  it("learns frequent sub-words and compresses text", () => {
    const model = trainBpe(corpus, 200);
    const tokens = encode(model, "deployment testing");
    expect(tokens.length).toBeLessThan("deployment testing".length);
    expect(model.vocab).toContain("deploy");
  });
  it("splits unseen words into known pieces and round-trips", () => {
    const model = trainBpe(corpus, 200);
    const text = "redeploying retesting";
    const tokens = encode(model, text);
    expect(tokens.length).toBeGreaterThan(2);
    expect(decode(tokens)).toBe(text);
  });
  it("is deterministic", () => {
    expect(trainBpe(corpus, 50).merges).toEqual(trainBpe(corpus, 50).merges);
  });
  it("maps tokens to stable ids", () => {
    const v = new Vocabulary(["a", "b"]);
    expect(v.ids(["b", "a", "c"])).toEqual([1, 0, 2]);
    expect(v.tokens([2])).toEqual(["c"]);
  });
});
