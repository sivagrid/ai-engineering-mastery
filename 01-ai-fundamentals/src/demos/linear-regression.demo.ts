import { fileURLToPath } from "node:url";
import { loadCsv } from "../data/datasets.js";
import { StandardScaler, trainTestSplit } from "../data/preprocessing.js";
import { mae, r2 } from "../metrics.js";
import { LinearRegression } from "../models/linear-regression.js";

const ds = loadCsv(fileURLToPath(new URL("../../data/housing.csv", import.meta.url)), "price_k");
const { XTrain, yTrain, XTest, yTest } = trainTestSplit(ds.X, ds.y, 0.25);
const scaler = new StandardScaler().fit(XTrain);
const Xtr = scaler.transform(XTrain);
const Xte = scaler.transform(XTest);

const closed = new LinearRegression().fitNormalEquation(Xtr, yTrain);
const gd = new LinearRegression();
const history = gd.fitGradientDescent(Xtr, yTrain, { learningRate: 0.05, epochs: 3000 });

console.log("=== Linear regression on data/housing.csv (target: price_k) ===");
console.log(`train rows: ${XTrain.length}, test rows: ${XTest.length}`);
console.log("\nStandardised feature weights (bigger |w| = stronger effect):");
ds.featureNames.forEach((f, j) => console.log(`  ${f.padEnd(12)} normal-eq ${closed.weights[j]!.toFixed(2).padStart(8)}   GD ${gd.weights[j]!.toFixed(2).padStart(8)}`));
console.log(`  ${"bias".padEnd(12)} normal-eq ${closed.bias.toFixed(2).padStart(8)}   GD ${gd.bias.toFixed(2).padStart(8)}`);
console.log(`\nGD loss: first ${history.loss[0]!.toFixed(1)} -> last ${history.loss.at(-1)!.toFixed(1)} after ${history.loss.length} epochs`);
const pred = closed.predict(Xte);
console.log(`Test R²: ${r2(yTest, pred).toFixed(3)}   Test MAE: ${mae(yTest, pred).toFixed(1)}k`);
