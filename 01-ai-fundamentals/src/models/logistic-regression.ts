import { dot, sigmoid, zeros, type Matrix, type Vector } from "../math/linalg.js";
import { logLoss } from "../metrics.js";

export interface LogisticOptions {
  learningRate?: number;
  epochs?: number;
  l2?: number;
}

/**
 * Binary logistic regression: p(y=1|x) = σ(w·x + b), trained by minimising cross-entropy.
 * The gradient of cross-entropy w.r.t. the logit is simply (p - y) — the same elegant
 * result that appears again in softmax classifiers and neural network output layers.
 */
export class LogisticRegression {
  weights: Vector = [];
  bias = 0;

  predictProba(X: Matrix): Vector {
    if (!this.weights.length) throw new Error("LogisticRegression: model is not trained");
    return X.map((x) => sigmoid(dot(this.weights, x) + this.bias));
  }

  /** threshold trades precision against recall: raise it to reduce false positives. */
  predict(X: Matrix, threshold = 0.5): Vector {
    return this.predictProba(X).map((p) => (p >= threshold ? 1 : 0));
  }

  fit(X: Matrix, y: Vector, opts: LogisticOptions = {}): { loss: number[] } {
    const { learningRate = 0.1, epochs = 1000, l2 = 0 } = opts;
    if (y.some((v) => v !== 0 && v !== 1)) throw new Error("LogisticRegression: labels must be 0 or 1");
    const n = X.length;
    const d = X[0]!.length;
    this.weights = zeros(d);
    this.bias = 0;
    const loss: number[] = [];
    for (let epoch = 0; epoch < epochs; epoch++) {
      const p = this.predictProba(X);
      const gradW = zeros(d);
      let gradB = 0;
      for (let i = 0; i < n; i++) {
        const err = p[i]! - y[i]!;
        for (let j = 0; j < d; j++) gradW[j]! += (err * X[i]![j]!) / n;
        gradB += err / n;
      }
      for (let j = 0; j < d; j++) this.weights[j]! -= learningRate * (gradW[j]! + l2 * this.weights[j]!);
      this.bias -= learningRate * gradB;
      if (epoch % 10 === 0 || epoch === epochs - 1) loss.push(logLoss(y, p));
    }
    return { loss };
  }
}
