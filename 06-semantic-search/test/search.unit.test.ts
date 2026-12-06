import { describe, expect, it } from "vitest";
import { ndcgAtK, precisionAtK, reciprocalRank, recallAtK } from "../src/eval/metrics.js";
import { Bm25Index } from "../src/search/bm25.js";
import { reciprocalRankFusion, weightedScoreFusion } from "../src/search/hybrid.js";

describe("BM25", () => {
  const idx = new Bm25Index();
  idx.add("a", "postgres index tuning for slow queries");
  idx.add("b", "redis cache invalidation");
  idx.add("c", "postgres backups postgres restore postgres postgres");
  it("ranks documents containing query terms", () => {
    expect(idx.search("slow postgres query")[0]!.id).toBe("a");
  });
  it("rare terms have higher IDF than common ones", () => {
    expect(idx.idf("redis")).toBeGreaterThan(idx.idf("postgres"));
  });
  it("saturates term frequency (repeating a word has diminishing returns)", () => {
    const s = idx.search("postgres");
    expect(s[0]!.id).toBe("c");
    expect(s[0]!.score / s[1]!.score).toBeLessThan(4);
  });
  it("returns nothing for unknown terms", () => expect(idx.search("kubernetes")).toEqual([]));
});

describe("fusion", () => {
  const a = [{ id: "x", score: 10 }, { id: "y", score: 5 }];
  const b = [{ id: "y", score: 0.9 }, { id: "z", score: 0.8 }];
  it("RRF rewards documents found by both lists", () => {
    expect(reciprocalRankFusion([a, b])[0]!.id).toBe("y");
  });
  it("RRF supports weights", () => {
    // a zero weight ignores list b entirely, so list a's order wins
    expect(reciprocalRankFusion([a, b], 60, [1, 0])[0]!.id).toBe("x");
  });
  it("weighted score fusion normalises scores", () => {
    expect(weightedScoreFusion([a, b], [1, 1]).map((d) => d.id)).toContain("z");
  });
});

describe("metrics", () => {
  const ranked = ["d3", "d1", "d7", "d2"];
  it("computes recall, precision, RR and nDCG", () => {
    expect(recallAtK(ranked, ["d1", "d2"], 2)).toBe(0.5);
    expect(precisionAtK(ranked, ["d1", "d2"], 2)).toBe(0.5);
    expect(reciprocalRank(ranked, ["d1"])).toBe(0.5);
    expect(ndcgAtK(["d1", "d2"], ["d1", "d2"], 2)).toBeCloseTo(1);
    expect(ndcgAtK(["x", "d1"], ["d1"], 2)).toBeCloseTo(1 / Math.log2(3));
  });
});
