# Linear Regression and Gradient Descent

Linear regression is the "hello world" of machine learning. That is not because it is trivial. It contains
every core idea in miniature: a model, a loss function, an optimisation procedure, regularisation and evaluation.

## The model

```
ŷ = w₁x₁ + w₂x₂ + … + w_d x_d + b = w · x + b
```

Each weight says how much the prediction changes when that feature increases by one unit and everything else is held
fixed. The bias `b` is the prediction when every feature is zero.

## The loss: mean squared error

We need a single number that says how wrong the model is across the dataset:

```
MSE = (1/n) Σᵢ (ŷᵢ − yᵢ)²
```

Squaring makes errors positive and penalises large errors much more than small ones. MSE is also smooth and
convex for linear models: it has a single bowl-shaped minimum, so gradient descent cannot get stuck.

## Solution 1: the normal equation (closed form)

Setting the gradient of MSE to zero and solving gives

```
θ = (XᵀX)⁻¹ Xᵀ y
```

where `X` has an extra column of ones so the bias is learned as one more weight. In code we never invert a matrix
explicitly. We solve the linear system `(XᵀX) θ = Xᵀy`, which is faster and numerically more stable:

```ts
fitNormalEquation(X: Matrix, y: Vector, l2 = 0): this {
  const Xb = X.map((row) => [...row, 1]);           // bias column
  const Xt = transpose(Xb);
  const XtX = matmul(Xt, Xb);
  for (let i = 0; i < XtX.length - 1; i++) XtX[i]![i]! += l2; // ridge, bias not penalised
  const theta = solve(XtX, matvec(Xt, y));
  this.bias = theta.pop()!;
  this.weights = theta;
  return this;
}
```

**Pros:** exact, no hyper-parameters. **Cons:** cost grows with `d³`, it needs the whole dataset in memory, and it does
not generalise to non-linear models. That's why it is rarely used beyond a few thousand features.

## Solution 2: gradient descent

The gradient of MSE with respect to weight `j` is

```
∂MSE/∂wⱼ = (2/n) Σᵢ (ŷᵢ − yᵢ) xᵢⱼ        ∂MSE/∂b = (2/n) Σᵢ (ŷᵢ − yᵢ)
```

Read it as: *each example pushes each weight in proportion to its error times its feature value.* The update loop:

```ts
for (let epoch = 0; epoch < epochs; epoch++) {
  const gradW = zeros(d);
  let gradB = 0;
  for (let i = 0; i < n; i++) {
    const err = this.predictOne(X[i]!) - y[i]!;
    for (let j = 0; j < d; j++) gradW[j]! += (2 * err * X[i]![j]!) / n;
    gradB += (2 * err) / n;
  }
  for (let j = 0; j < d; j++) this.weights[j]! -= learningRate * gradW[j]!;
  this.bias -= learningRate * gradB;
}
```

```mermaid
flowchart LR
  I[Initialise w = 0, b = 0] --> P[Predict ŷ for a batch]
  P --> L[Compute loss & gradient]
  L --> U[w ← w − η·∇w<br/>b ← b − η·∇b]
  U --> C{Converged or<br/>max epochs?}
  C -- no --> P
  C -- yes --> D[Done]
```

### The learning rate

The learning rate `η` is the most important hyper-parameter in all of deep learning.

| `η` | Behaviour |
|---|---|
| Too small | Converges painfully slowly |
| Good | Loss drops quickly then flattens |
| Too large | Overshoots the minimum, oscillates, or diverges to `NaN` |

The project detects divergence and throws `Training diverged at epoch N: lower the learning rate`. Try
`learningRate: 10` in the tests to see it.

### Batch, mini-batch and stochastic gradient descent

- **Batch GD** uses all `n` examples per update. The gradient is accurate, but each step is expensive.
- **Stochastic GD (SGD)** uses one example per update. Steps are cheap but noisy.
- **Mini-batch GD** uses 16–1024 examples. It is the standard: GPU-friendly, and the noise even helps escape poor regions.

An **epoch** is one pass over the dataset. Shuffle each epoch so batches are not correlated. The project's
`fitGradientDescent` supports `batchSize` and uses the seeded RNG for shuffling.

## Feature scaling matters

When one feature ranges over thousands (square feet) and another over single digits (bedrooms), the loss surface
becomes a long, thin valley. Gradient descent zig-zags across it. After standardisation the valley is round and
convergence is fast. In the housing demo, unscaled features need a tiny learning rate and still converge slowly.
Scaled features converge in about 2,000 epochs at `η = 0.05`.

## Regularisation: ridge (L2) and lasso (L1)

With many features and few examples, least squares fits noise and its weights blow up. **Ridge** adds a penalty:

```
L = MSE + λ Σⱼ wⱼ²
```

It shrinks weights towards zero, trading a little bias for a large reduction in variance. **Lasso** uses `λ Σ |wⱼ|`
and drives some weights to exactly zero, which also selects features. The bias term is not regularised. The test
`ridge (L2) shrinks weights` verifies the shrinking effect.

## Evaluating a regression model

| Metric | Formula | Notes |
|---|---|---|
| MSE | mean of squared errors | Same units as `y²`; sensitive to outliers |
| RMSE | `√MSE` | Back in the units of `y` |
| MAE | mean of absolute errors | Robust to outliers; easy to explain |
| R² | `1 − SS_res / SS_tot` | 1 = perfect, 0 = no better than predicting the mean, can be negative |

Always report metrics on **held-out** data. The housing demo prints a test R² of about 0.99 and a test MAE of about
9.5k. That is good because the synthetic data really is close to linear. Real data is rarely this kind.

## Interpreting the weights

With standardised features, weights are comparable: the largest `|w|` is the most influential feature *in this
model*. Be careful:

- **Correlation is not causation.** A weight shows association in this data, not what happens if you intervene.
- **Collinearity.** When two features are strongly correlated (sqft and bedrooms), their weights become unstable
  and can even flip sign. Ridge regression helps.

## Beyond straight lines

"Linear" means linear *in the parameters*, not in the inputs. Add `x²` or `x₁x₂` as extra features and linear
regression fits curves. This is the idea behind feature engineering, and neural networks learn such features
automatically (chapter 6).

## Key takeaways

- Model `ŷ = w·x + b`, loss MSE, optimise with the normal equation (small `d`) or gradient descent (everything else).
- Gradient descent repeatedly steps against the gradient; the learning rate decides whether it converges.
- Standardise features; regularise when features are many or correlated; always evaluate on held-out data.
