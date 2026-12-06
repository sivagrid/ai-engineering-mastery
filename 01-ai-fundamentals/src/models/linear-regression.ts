import { dot, matmul, matvec, solve, transpose, zeros, type Matrix, type Vector } from "../math/linalg.js";
import { Rng } from "../math/random.js";
import { mse } from "../metrics.js";

export interface GdOptions {
  learningRate?: number;
  epochs?: number;
  /** L2 penalty λ (ridge). 0 = plain least squares. */
  l2?: number;
  /** Mini-batch size. Omit for full-batch gradient descent. */
  batchSize?: number;
  seed?: number;
  /** Stop when the loss improves less than this between epochs. */
  tolerance?: number;
}

export interface TrainingHistory {
  loss: number[];
}

/**
 * Linear regression  ŷ = w·x + b.
 * Two training strategies:
 *  - fitNormalEquation: closed form w = (XᵀX + λI)⁻¹ Xᵀy  (exact, O(d³), fine for small d)
 *  - fitGradientDescent: iterative, scales to large data, the same idea used to train neural networks
 */
export class LinearRegression {
  weights: Vector = [];
  bias = 0;

  predictOne(x: Vector): number {
    if (!this.weights.length) throw new Error("LinearRegression: model is not trained");
    return dot(this.weights, x) + this.bias;
  }

  predict(X: Matrix): Vector {
    return X.map((x) => this.predictOne(x));
  }

  fitNormalEquation(X: Matrix, y: Vector, l2 = 0): this {
    // Append a column of ones so the bias is learned as an extra weight.
    const Xb = X.map((row) => [...row, 1]);
    const Xt = transpose(Xb);
    const XtX = matmul(Xt, Xb);
    // Do not regularise the bias term (last index).
    for (let i = 0; i < XtX.length - 1; i++) XtX[i]![i]! += l2;
    const Xty = matvec(Xt, y);
    const theta = solve(XtX, Xty);
    this.bias = theta.pop()!;
    this.weights = theta;
    return this;
  }

  fitGradientDescent(X: Matrix, y: Vector, opts: GdOptions = {}): TrainingHistory {
    const { learningRate = 0.05, epochs = 500, l2 = 0, batchSize, seed = 0, tolerance = 1e-10 } = opts;
    if (X.length !== y.length || X.length === 0) throw new Error("fitGradientDescent: invalid data");
    const d = X[0]!.length;
    this.weights = zeros(d);
    this.bias = 0;
    const rng = new Rng(seed);
    const history: TrainingHistory = { loss: [] };
    const indices = X.map((_, i) => i);

    for (let epoch = 0; epoch < epochs; epoch++) {
      const order = batchSize ? rng.shuffle(indices) : indices;
      const size = batchSize ?? X.length;
      for (let start = 0; start < order.length; start += size) {
        const batch = order.slice(start, start + size);
        const gradW = zeros(d);
        let gradB = 0;
        for (const i of batch) {
          // dL/dŷ for L = (ŷ - y)²  is 2(ŷ - y)
          const err = this.predictOne(X[i]!) - y[i]!;
          for (let j = 0; j < d; j++) gradW[j]! += (2 * err * X[i]![j]!) / batch.length;
          gradB += (2 * err) / batch.length;
        }
        for (let j = 0; j < d; j++) this.weights[j]! -= learningRate * (gradW[j]! + 2 * l2 * this.weights[j]!);
        this.bias -= learningRate * gradB;
      }
      const loss = mse(y, this.predict(X));
      if (!Number.isFinite(loss)) throw new Error(`Training diverged at epoch ${epoch}: lower the learning rate`);
      const prev = history.loss.at(-1);
      history.loss.push(loss);
      if (prev !== undefined && Math.abs(prev - loss) < tolerance) break;
    }
    return history;
  }
}
