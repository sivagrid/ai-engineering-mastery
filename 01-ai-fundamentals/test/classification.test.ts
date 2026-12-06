import { describe, expect, it } from "vitest";
import { makeBlobs, makeMoons, makeXor } from "../src/data/datasets.js";
import { accuracy, confusionMatrix, f1, precision, recall, rocAuc } from "../src/metrics.js";
import { elbow, kMeans } from "../src/models/kmeans.js";
import { LogisticRegression } from "../src/models/logistic-regression.js";
import { gradientCheck, NeuralNetwork } from "../src/models/neural-network.js";

describe("metrics", () => {
  const yTrue = [1, 1, 1, 0, 0, 0];
  const yPred = [1, 1, 0, 1, 0, 0];
  it("computes precision, recall, F1 and confusion matrix", () => {
    expect(precision(yTrue, yPred)).toBeCloseTo(2 / 3);
    expect(recall(yTrue, yPred)).toBeCloseTo(2 / 3);
    expect(f1(yTrue, yPred)).toBeCloseTo(2 / 3);
    expect(confusionMatrix(yTrue, yPred, 2)).toEqual([[2, 1], [1, 2]]);
  });
  it("computes ROC AUC", () => {
    expect(rocAuc([1, 1, 0, 0], [0.9, 0.8, 0.3, 0.1])).toBe(1);
    expect(rocAuc([1, 0], [0.5, 0.5])).toBe(0.5);
  });
});

describe("LogisticRegression", () => {
  it("separates linearly separable blobs", () => {
    const ds = makeBlobs(50, [[-2, -2], [2, 2]]);
    const m = new LogisticRegression();
    const h = m.fit(ds.X, ds.y, { epochs: 500 });
    expect(h.loss.at(-1)!).toBeLessThan(h.loss[0]!);
    expect(accuracy(ds.y, m.predict(ds.X))).toBeGreaterThan(0.97);
  });
  it("cannot solve XOR (a linear decision boundary)", () => {
    const ds = makeXor();
    const m = new LogisticRegression();
    m.fit(ds.X, ds.y, { epochs: 2000 });
    expect(accuracy(ds.y, m.predict(ds.X))).toBeLessThanOrEqual(0.75);
  });
});

describe("kMeans", () => {
  const ds = makeBlobs(40, [[0, 0], [6, 6], [0, 6]], 0.6);
  it("finds well-separated clusters", () => {
    const r = kMeans(ds.X, 3);
    // every true cluster should map to a single predicted label
    for (let c = 0; c < 3; c++) {
      const labels = new Set(r.labels.filter((_, i) => ds.y[i] === c));
      expect(labels.size).toBe(1);
    }
  });
  it("elbow: inertia decreases as k grows", () => {
    const curve = elbow(ds.X, 5);
    for (let i = 1; i < curve.length; i++) expect(curve[i]!.inertia).toBeLessThanOrEqual(curve[i - 1]!.inertia + 1e-9);
  });
});

describe("NeuralNetwork", () => {
  it("backprop gradients match numerical gradients", () => {
    const net = new NeuralNetwork({ layers: [3, 5, 4, 3], activation: "tanh", seed: 4 });
    expect(gradientCheck(net, [0.3, -0.7, 0.2], 2)).toBeLessThan(1e-4);
  });
  it("solves XOR with one hidden layer", () => {
    const ds = makeXor();
    const net = new NeuralNetwork({ layers: [2, 8, 2], activation: "tanh", seed: 2 });
    net.train(ds.X, ds.y, { epochs: 500, learningRate: 0.05, batchSize: 4 });
    expect(net.predict(ds.X)).toEqual(ds.y);
  });
  it("classifies two moons with high accuracy", () => {
    const ds = makeMoons(200, 0.1);
    const net = new NeuralNetwork({ layers: [2, 16, 16, 2], seed: 1 });
    const history = net.train(ds.X, ds.y, { epochs: 150, learningRate: 0.01 });
    expect(history.at(-1)!).toBeLessThan(history[0]!);
    expect(accuracy(ds.y, net.predict(ds.X))).toBeGreaterThan(0.95);
  });
  it("validates labels", () => {
    const net = new NeuralNetwork({ layers: [2, 2] });
    expect(() => net.train([[0, 0]], [5])).toThrow(/labels/);
  });
});
