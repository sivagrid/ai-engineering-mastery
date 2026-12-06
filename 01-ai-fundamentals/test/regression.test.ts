import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadCsv, makeLinear } from "../src/data/datasets.js";
import { StandardScaler, trainTestSplit } from "../src/data/preprocessing.js";
import { r2 } from "../src/metrics.js";
import { LinearRegression } from "../src/models/linear-regression.js";

describe("LinearRegression", () => {
  const data = makeLinear(200, [2, -3], 5, 0.05);

  it("normal equation recovers the true weights", () => {
    const m = new LinearRegression().fitNormalEquation(data.X, data.y);
    expect(m.weights[0]).toBeCloseTo(2, 1);
    expect(m.weights[1]).toBeCloseTo(-3, 1);
    expect(m.bias).toBeCloseTo(5, 1);
  });

  it("gradient descent converges to the same solution and loss decreases", () => {
    const m = new LinearRegression();
    const h = m.fitGradientDescent(data.X, data.y, { learningRate: 0.05, epochs: 2000 });
    expect(h.loss.at(-1)!).toBeLessThan(h.loss[0]!);
    expect(m.weights[0]).toBeCloseTo(2, 1);
    expect(m.bias).toBeCloseTo(5, 1);
  });

  it("mini-batch SGD also learns", () => {
    const m = new LinearRegression();
    m.fitGradientDescent(data.X, data.y, { learningRate: 0.01, epochs: 100, batchSize: 16 });
    expect(r2(data.y, m.predict(data.X))).toBeGreaterThan(0.99);
  });

  it("ridge (L2) shrinks weights", () => {
    const plain = new LinearRegression().fitNormalEquation(data.X, data.y, 0);
    const ridge = new LinearRegression().fitNormalEquation(data.X, data.y, 500);
    expect(Math.abs(ridge.weights[0]!)).toBeLessThan(Math.abs(plain.weights[0]!));
  });

  it("detects divergence with a learning rate that is too large", () => {
    expect(() => new LinearRegression().fitGradientDescent(data.X, data.y, { learningRate: 10, epochs: 200 })).toThrow(/diverged/);
  });

  it("fits the bundled housing dataset with good R² on held-out data", () => {
    const ds = loadCsv(fileURLToPath(new URL("../data/housing.csv", import.meta.url)), "price_k");
    const split = trainTestSplit(ds.X, ds.y, 0.25);
    const scaler = new StandardScaler().fit(split.XTrain);
    const m = new LinearRegression().fitNormalEquation(scaler.transform(split.XTrain), split.yTrain);
    expect(r2(split.yTest, m.predict(scaler.transform(split.XTest)))).toBeGreaterThan(0.8);
  });
});
