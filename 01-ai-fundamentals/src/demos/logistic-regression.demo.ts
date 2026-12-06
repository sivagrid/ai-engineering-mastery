import { makeBlobs } from "../data/datasets.js";
import { trainTestSplit } from "../data/preprocessing.js";
import { accuracy, confusionMatrix, f1, precision, recall, rocAuc } from "../metrics.js";
import { LogisticRegression } from "../models/logistic-regression.js";

// Overlapping clusters so the threshold matters.
const ds = makeBlobs(150, [[-1, -1], [1, 1]], 1.0);
const { XTrain, yTrain, XTest, yTest } = trainTestSplit(ds.X, ds.y, 0.3);
const model = new LogisticRegression();
const { loss } = model.fit(XTrain, yTrain, { epochs: 800 });
const probs = model.predictProba(XTest);

console.log("=== Logistic regression on overlapping blobs ===");
console.log(`log-loss: ${loss[0]!.toFixed(3)} -> ${loss.at(-1)!.toFixed(3)}`);
console.log(`weights: [${model.weights.map((w) => w.toFixed(2)).join(", ")}], bias ${model.bias.toFixed(2)}`);
console.log(`ROC AUC: ${rocAuc(yTest, probs).toFixed(3)}\n`);
console.log("threshold  accuracy  precision  recall  f1");
for (const t of [0.3, 0.5, 0.7]) {
  const pred = model.predict(XTest, t);
  console.log(`${t.toFixed(1).padStart(9)}  ${accuracy(yTest, pred).toFixed(3).padStart(8)}  ${precision(yTest, pred).toFixed(3).padStart(9)}  ${recall(yTest, pred).toFixed(3).padStart(6)}  ${f1(yTest, pred).toFixed(3)}`);
}
console.log("\nConfusion matrix @0.5 (rows=true, cols=pred):", JSON.stringify(confusionMatrix(yTest, model.predict(XTest), 2)));
