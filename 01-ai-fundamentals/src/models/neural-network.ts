import { argmax, softmax, type Matrix, type Vector } from "../math/linalg.js";
import { Rng } from "../math/random.js";

export type Activation = "relu" | "tanh" | "sigmoid";

const act: Record<Activation, { f: (z: number) => number; df: (z: number, a: number) => number }> = {
  relu: { f: (z) => (z > 0 ? z : 0), df: (z) => (z > 0 ? 1 : 0) },
  tanh: { f: Math.tanh, df: (_z, a) => 1 - a * a },
  sigmoid: { f: (z) => 1 / (1 + Math.exp(-z)), df: (_z, a) => a * (1 - a) },
};

interface Layer {
  W: Matrix; // [out][in]
  b: Vector; // [out]
}

export interface NetworkOptions {
  /** e.g. [2, 16, 16, 2] = 2 inputs, two hidden layers of 16, 2 output classes */
  layers: number[];
  activation?: Activation;
  seed?: number;
}

export interface TrainOptions {
  epochs?: number;
  learningRate?: number;
  batchSize?: number;
  /** L2 weight decay */
  l2?: number;
  optimizer?: "sgd" | "adam";
  seed?: number;
  onEpoch?: (epoch: number, loss: number) => void;
}

interface ForwardCache {
  zs: Vector[]; // pre-activations per layer
  as: Vector[]; // activations per layer (as[0] = input)
}

/**
 * Multi-layer perceptron classifier with softmax output and cross-entropy loss.
 * Implements forward pass, backpropagation, SGD and Adam from first principles.
 */
export class NeuralNetwork {
  readonly layers: Layer[];
  private readonly activation: Activation;
  // Adam moment estimates (lazily created)
  private m?: Layer[];
  private v?: Layer[];
  private t = 0;

  constructor(opts: NetworkOptions) {
    const { layers, activation = "relu", seed = 1 } = opts;
    if (layers.length < 2 || layers.some((n) => !Number.isInteger(n) || n < 1)) {
      throw new Error("NeuralNetwork: layers must be at least [inputs, outputs] of positive integers");
    }
    this.activation = activation;
    const rng = new Rng(seed);
    this.layers = [];
    for (let l = 1; l < layers.length; l++) {
      const fanIn = layers[l - 1]!;
      const fanOut = layers[l]!;
      // He init for ReLU, Xavier/Glorot for tanh/sigmoid — keeps activations from exploding or vanishing.
      const sd = activation === "relu" ? Math.sqrt(2 / fanIn) : Math.sqrt(1 / fanIn);
      this.layers.push({
        W: Array.from({ length: fanOut }, () => Array.from({ length: fanIn }, () => rng.normal(0, sd))),
        b: new Array<number>(fanOut).fill(0),
      });
    }
  }

  private forward(x: Vector): ForwardCache {
    const zs: Vector[] = [];
    const as: Vector[] = [x];
    this.layers.forEach((layer, l) => {
      const input = as[l]!;
      if (input.length !== layer.W[0]!.length) throw new Error(`forward: expected ${layer.W[0]!.length} inputs, got ${input.length}`);
      const z = layer.W.map((row, i) => row.reduce((s, w, j) => s + w * input[j]!, layer.b[i]!));
      zs.push(z);
      const isOutput = l === this.layers.length - 1;
      as.push(isOutput ? softmax(z) : z.map(act[this.activation].f));
    });
    return { zs, as };
  }

  predictProba(X: Matrix): Matrix {
    return X.map((x) => this.forward(x).as.at(-1)!);
  }

  predict(X: Matrix): number[] {
    return this.predictProba(X).map(argmax);
  }

  /** Mean cross-entropy loss (+ optional L2) over a dataset. */
  loss(X: Matrix, y: number[], l2 = 0): number {
    const probs = this.predictProba(X);
    const ce = -probs.reduce((s, p, i) => s + Math.log(Math.max(p[y[i]!]!, 1e-12)), 0) / X.length;
    const reg = l2 * 0.5 * this.layers.reduce((s, L) => s + L.W.flat().reduce((a, w) => a + w * w, 0), 0);
    return ce + reg;
  }

  /** Backpropagation for one example: returns gradients with the same shape as the layers. */
  gradients(x: Vector, label: number): Layer[] {
    const { zs, as } = this.forward(x);
    const L = this.layers.length;
    const grads: Layer[] = this.layers.map((layer) => ({
      W: layer.W.map((row) => row.map(() => 0)),
      b: layer.b.map(() => 0),
    }));
    // Softmax + cross-entropy: dLoss/dz = p - onehot(y)
    let delta = as[L]!.map((p, i) => p - (i === label ? 1 : 0));
    for (let l = L - 1; l >= 0; l--) {
      const input = as[l]!;
      for (let i = 0; i < delta.length; i++) {
        grads[l]!.b[i] = delta[i]!;
        for (let j = 0; j < input.length; j++) grads[l]!.W[i]![j] = delta[i]! * input[j]!;
      }
      if (l > 0) {
        const W = this.layers[l]!.W;
        const prevDelta = new Array<number>(input.length).fill(0);
        for (let j = 0; j < input.length; j++) {
          let s = 0;
          for (let i = 0; i < delta.length; i++) s += W[i]![j]! * delta[i]!;
          prevDelta[j] = s * act[this.activation].df(zs[l - 1]![j]!, input[j]!);
        }
        delta = prevDelta;
      }
    }
    return grads;
  }

  train(X: Matrix, y: number[], opts: TrainOptions = {}): number[] {
    const { epochs = 200, learningRate = 0.05, batchSize = 16, l2 = 0, optimizer = "adam", seed = 3, onEpoch } = opts;
    if (X.length !== y.length || !X.length) throw new Error("train: X and y must be non-empty and equal length");
    const outputs = this.layers.at(-1)!.b.length;
    if (y.some((l) => !Number.isInteger(l) || l < 0 || l >= outputs)) throw new Error(`train: labels must be integers in [0, ${outputs - 1}]`);
    const rng = new Rng(seed);
    const history: number[] = [];
    const idx = X.map((_, i) => i);
    for (let epoch = 0; epoch < epochs; epoch++) {
      const order = rng.shuffle(idx);
      for (let s = 0; s < order.length; s += batchSize) {
        const batch = order.slice(s, s + batchSize);
        const acc = this.layers.map((layer) => ({ W: layer.W.map((r) => r.map(() => 0)), b: layer.b.map(() => 0) }));
        for (const i of batch) {
          const g = this.gradients(X[i]!, y[i]!);
          g.forEach((gl, l) => {
            gl.b.forEach((v, k) => (acc[l]!.b[k]! += v / batch.length));
            gl.W.forEach((row, r) => row.forEach((v, c) => (acc[l]!.W[r]![c]! += v / batch.length)));
          });
        }
        // weight decay (not applied to biases)
        acc.forEach((gl, l) => gl.W.forEach((row, r) => row.forEach((_, c) => (gl.W[r]![c]! += l2 * this.layers[l]!.W[r]![c]!))));
        if (optimizer === "adam") this.adamStep(acc, learningRate);
        else this.sgdStep(acc, learningRate);
      }
      const loss = this.loss(X, y, l2);
      if (!Number.isFinite(loss)) throw new Error(`Training diverged at epoch ${epoch}`);
      history.push(loss);
      onEpoch?.(epoch, loss);
    }
    return history;
  }

  private sgdStep(grads: Layer[], lr: number): void {
    grads.forEach((g, l) => {
      const layer = this.layers[l]!;
      g.b.forEach((v, i) => (layer.b[i]! -= lr * v));
      g.W.forEach((row, i) => row.forEach((v, j) => (layer.W[i]![j]! -= lr * v)));
    });
  }

  /** Adam: per-parameter adaptive learning rates using running means of gradients and squared gradients. */
  private adamStep(grads: Layer[], lr: number, beta1 = 0.9, beta2 = 0.999, eps = 1e-8): void {
    const zerosLike = () => this.layers.map((L) => ({ W: L.W.map((r) => r.map(() => 0)), b: L.b.map(() => 0) }));
    this.m ??= zerosLike();
    this.v ??= zerosLike();
    this.t++;
    const c1 = 1 - beta1 ** this.t;
    const c2 = 1 - beta2 ** this.t;
    const update = (param: Vector, g: Vector, m: Vector, v: Vector) => {
      for (let i = 0; i < param.length; i++) {
        m[i] = beta1 * m[i]! + (1 - beta1) * g[i]!;
        v[i] = beta2 * v[i]! + (1 - beta2) * g[i]! ** 2;
        param[i]! -= (lr * (m[i]! / c1)) / (Math.sqrt(v[i]! / c2) + eps);
      }
    };
    grads.forEach((g, l) => {
      const layer = this.layers[l]!;
      update(layer.b, g.b, this.m![l]!.b, this.v![l]!.b);
      g.W.forEach((row, i) => update(layer.W[i]!, row, this.m![l]!.W[i]!, this.v![l]!.W[i]!));
    });
  }
}

/**
 * Numerical gradient check: compares backprop gradients with finite differences.
 * Returns the maximum relative error (should be < 1e-4 for a correct implementation).
 */
export function gradientCheck(net: NeuralNetwork, x: Vector, label: number, eps = 1e-5): number {
  const analytic = net.gradients(x, label);
  let maxRel = 0;
  net.layers.forEach((layer, l) => {
    layer.W.forEach((row, i) =>
      row.forEach((w, j) => {
        row[j] = w + eps;
        const lp = net.loss([x], [label]);
        row[j] = w - eps;
        const lm = net.loss([x], [label]);
        row[j] = w;
        const numeric = (lp - lm) / (2 * eps);
        const a = analytic[l]!.W[i]![j]!;
        const rel = Math.abs(numeric - a) / Math.max(1e-8, Math.abs(numeric) + Math.abs(a));
        maxRel = Math.max(maxRel, rel);
      }),
    );
  });
  return maxRel;
}
