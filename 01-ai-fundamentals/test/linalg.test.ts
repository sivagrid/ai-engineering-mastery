import { describe, expect, it } from "vitest";
import { dot, matmul, ShapeError, softmax, solve, transpose } from "../src/math/linalg.js";
import { Rng } from "../src/math/random.js";

describe("linear algebra", () => {
  it("computes dot products and rejects shape mismatches", () => {
    expect(dot([1, 2, 3], [4, 5, 6])).toBe(32);
    expect(() => dot([1], [1, 2])).toThrow(ShapeError);
  });

  it("multiplies and transposes matrices", () => {
    expect(matmul([[1, 2], [3, 4]], [[5], [6]])).toEqual([[17], [39]]);
    expect(transpose([[1, 2, 3]])).toEqual([[1], [2], [3]]);
  });

  it("solves linear systems", () => {
    const x = solve([[2, 1], [1, 3]], [3, 5]);
    expect(x[0]).toBeCloseTo(0.8);
    expect(x[1]).toBeCloseTo(1.4);
  });

  it("softmax is stable for large logits and sums to 1", () => {
    const p = softmax([1000, 1001, 1002]);
    expect(p.reduce((a, b) => a + b)).toBeCloseTo(1);
    expect(p[2]).toBeGreaterThan(p[1]!);
  });

  it("seeded RNG is reproducible", () => {
    const a = new Rng(9);
    const b = new Rng(9);
    expect([a.next(), a.next()]).toEqual([b.next(), b.next()]);
  });
});
