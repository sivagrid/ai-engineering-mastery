import { makeMoons, makeXor } from "../data/datasets.js";
import { trainTestSplit } from "../data/preprocessing.js";
import { accuracy } from "../metrics.js";
import { LogisticRegression } from "../models/logistic-regression.js";
import { NeuralNetwork } from "../models/neural-network.js";

console.log("=== XOR: linear model vs neural network ===");
const xor = makeXor();
const lin = new LogisticRegression();
lin.fit(xor.X, xor.y, { epochs: 2000 });
console.log(`logistic regression accuracy: ${accuracy(xor.y, lin.predict(xor.X))}`);
const net = new NeuralNetwork({ layers: [2, 8, 2], activation: "tanh", seed: 2 });
net.train(xor.X, xor.y, { epochs: 500, learningRate: 0.05, batchSize: 4 });
console.log(`neural network accuracy:      ${accuracy(xor.y, net.predict(xor.X))}`);

console.log("\n=== Two moons (300 points, 30% held out) ===");
const moons = makeMoons(300, 0.15);
const { XTrain, yTrain, XTest, yTest } = trainTestSplit(moons.X, moons.y, 0.3);
for (const optimizer of ["sgd", "adam"] as const) {
  const model = new NeuralNetwork({ layers: [2, 16, 16, 2], seed: 1 });
  const losses = model.train(XTrain, yTrain, { epochs: 150, learningRate: optimizer === "adam" ? 0.01 : 0.1, optimizer });
  console.log(`${optimizer.padEnd(4)} loss ${losses[0]!.toFixed(3)} -> ${losses.at(-1)!.toFixed(3)} | train acc ${accuracy(yTrain, model.predict(XTrain)).toFixed(3)} | test acc ${accuracy(yTest, model.predict(XTest)).toFixed(3)}`);
}
