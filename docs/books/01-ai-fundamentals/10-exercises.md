# Exercises and Solutions

Do each exercise in the `01-ai-fundamentals` project. Add a test for every exercise, because a test is how you
prove the change works. Solutions are sketches: they show the key code, not every line.

## Exercise 1 — Polynomial features

Generate data from `y = 3x² − 2x + 1 + noise`. Fit plain linear regression, then add an `x²` feature and refit.
Compare R².

**Solution.**

```ts
const rng = new Rng(1);
const xs = Array.from({ length: 100 }, () => rng.uniform(-3, 3));
const y = xs.map((x) => 3 * x * x - 2 * x + 1 + rng.normal(0, 0.3));
const linear = new LinearRegression().fitNormalEquation(xs.map((x) => [x]), y);
const poly = new LinearRegression().fitNormalEquation(xs.map((x) => [x, x * x]), y);
// r2(linear) ≈ 0.0–0.3 ; r2(poly) > 0.99 ; poly.weights ≈ [-2, 3], bias ≈ 1
```

The model is still linear *in its parameters*; only the input representation changed.

## Exercise 2 — Early stopping

Add a `validation?: { X: Matrix; y: number[] }` and `patience?: number` option to `NeuralNetwork.train`. Stop when
validation loss hasn't improved for `patience` epochs, and restore the best weights.

**Solution sketch.**

```ts
let best = Infinity, bestWeights = structuredClone(this.layers), badEpochs = 0;
// ...after each epoch:
const valLoss = this.loss(validation.X, validation.y);
if (valLoss < best - 1e-6) { best = valLoss; bestWeights = structuredClone(this.layers); badEpochs = 0; }
else if (++badEpochs >= patience) { this.layers.splice(0, this.layers.length, ...bestWeights); break; }
```

Test: on two moons with a deliberately oversized network and 1,000 epochs, early stopping should halt before
epoch 1,000 and keep test accuracy within 2 points of the best observed.

## Exercise 3 — Multiclass softmax regression

Generalise logistic regression to `k` classes: weights `W ∈ ℝ^(k×d)`, logits `Wx + b`, softmax, and
cross-entropy. The gradient for row `c` is `(p_c − 1[y = c]) · x`.

**Solution sketch.**

```ts
for (let i = 0; i < n; i++) {
  const p = softmax(W.map((w, c) => dot(w, X[i]!) + b[c]!));
  p.forEach((pc, c) => {
    const err = pc - (y[i] === c ? 1 : 0);
    for (let j = 0; j < d; j++) gradW[c]![j]! += (err * X[i]![j]!) / n;
    gradB[c]! += err / n;
  });
}
```

Test on `makeBlobs(50, [[0,0],[4,0],[2,4]])`: accuracy should exceed 95%.

## Exercise 4 — Learning-rate schedule

Add step decay: multiply the learning rate by 0.5 every 50 epochs. Compare loss curves with a constant rate.

**Solution.** Compute `const lr = learningRate * 0.5 ** Math.floor(epoch / 50)` at the start of each epoch and pass it
to the optimiser step. With SGD on two moons, decay usually reaches a lower final loss with less oscillation.

## Exercise 5 — Silhouette score

For each point, `a` = mean distance to its own cluster's other points, `b` = lowest mean distance to the points of
any other cluster, and `s = (b − a) / max(a, b)`. Average over all points.

**Solution sketch.**

```ts
export function silhouette(X: Matrix, labels: number[]): number {
  const ks = [...new Set(labels)];
  const scores = X.map((x, i) => {
    const meanDist = (c: number) => {
      const members = X.filter((_, j) => labels[j] === c && j !== i);
      return members.reduce((s, m) => s + euclidean(x, m), 0) / Math.max(1, members.length);
    };
    const a = meanDist(labels[i]!);
    const b = Math.min(...ks.filter((c) => c !== labels[i]).map(meanDist));
    return (b - a) / Math.max(a, b);
  });
  return scores.reduce((s, v) => s + v, 0) / scores.length;
}
```

For the four-blob demo, the silhouette should peak at `k = 4`.

## Exercise 6 — Precision@threshold sweep

Write `bestThreshold(yTrue, probs, minPrecision)` that returns the lowest threshold whose precision is at least
`minPrecision` (maximising recall under a precision constraint), a common product requirement.

**Solution.** Sort the unique probabilities in ascending order. For each candidate threshold, compute precision and
recall, and return the first threshold that meets `minPrecision`. Because recall can only fall as the threshold
rises, the first qualifying threshold maximises recall.

## Exercise 7 — Implement momentum SGD

Add `optimizer: "momentum"` with velocity `v = 0.9 v + g; w −= η v`. Compare epochs-to-95%-accuracy against plain
SGD on two moons.

## Exercise 8 — Explain a failure

Set `activation: "sigmoid"` with layers `[2, 16, 16, 16, 16, 2]` and SGD. Training stalls. Explain why (vanishing
gradients: the sigmoid derivative is at most 0.25, multiplied across layers) and fix it two different ways (ReLU + He
initialisation; or Adam with tanh).

## Mini-project — Ticket priority classifier

Create a CSV of 200 synthetic support tickets with numeric features (`customer_tier`, `words`, `contains_outage_terms`,
`hours_since_last_ticket`) and a binary label `urgent`. Train logistic regression and a small neural network, report
precision/recall/F1/AUC on a held-out set, pick a threshold for ≥ 90% precision, and write a one-paragraph
recommendation as you would to a product manager.
