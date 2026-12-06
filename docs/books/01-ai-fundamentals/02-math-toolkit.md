# The Math Toolkit

You need four areas of mathematics to read ML code: **linear algebra** (vectors and matrices), **calculus**
(derivatives and the chain rule), **probability** (distributions and likelihood) and a little **statistics**
(mean, variance, standardisation). This chapter covers exactly what later chapters use, with code.

## Vectors

A vector is an ordered list of numbers. In ML, an example with `d` features is a vector `x ∈ ℝᵈ`. A house becomes
`[sqft, bedrooms, age, distance]`. A sentence becomes a 1,024-dimensional embedding.

**Dot product.** `a · b = Σᵢ aᵢ bᵢ`. It is the most important operation in ML. A linear model is a dot product.
A neuron is a dot product followed by a non-linearity. Attention in transformers is a matrix of dot products.

```ts
export function dot(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new Error(`dot: length ${a.length} != ${b.length}`);
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!;
  return s;
}
```

**Norm (length).** `‖a‖ = √(a · a)`. **Cosine similarity** = `a · b / (‖a‖‖b‖)` measures the angle between
vectors and ignores their length. It is the default similarity for text embeddings (Book 06).

**Geometric intuition.** The dot product is large and positive when vectors point the same way, zero when they are
perpendicular (orthogonal), and negative when they point in opposite directions.

## Matrices

A matrix is a 2-D grid of numbers. A dataset with `n` examples and `d` features is a matrix `X ∈ ℝⁿˣᵈ`: one row per
example. A neural network layer with `d_in` inputs and `d_out` outputs stores its weights in `W ∈ ℝ^(d_out × d_in)`.

**Matrix–vector product** `Wx` takes the dot product of each row of `W` with `x`. That is a whole layer of neurons
computed at once. **Matrix–matrix product** `AB` requires `A` to have as many columns as `B` has rows:
`(m × k)(k × n) → (m × n)`. Most "shape mismatch" bugs in ML code are violations of this rule. That is why the project's
`matmul` throws a `ShapeError` with both shapes in the message.

```ts
export function matmul(a: number[][], b: number[][]): number[][] {
  const [ar, ac] = [a.length, a[0]?.length ?? 0];
  const [br, bc] = [b.length, b[0]?.length ?? 0];
  if (ac !== br) throw new ShapeError(`matmul: (${ar}x${ac}) · (${br}x${bc})`);
  const out = Array.from({ length: ar }, () => new Array<number>(bc).fill(0));
  for (let i = 0; i < ar; i++)
    for (let k = 0; k < ac; k++)
      for (let j = 0; j < bc; j++) out[i]![j]! += a[i]![k]! * b[k]![j]!;
  return out;
}
```

**Transpose** `Xᵀ` swaps rows and columns. **Identity** `I` has ones on the diagonal; `IX = X`.
**Solving** `Ax = b` (Gaussian elimination) gives the closed-form solution of linear regression in chapter 3.

> **Why GPUs?** A matrix multiply is millions of independent multiply-adds, which is exactly what GPUs parallelise.
> Deep learning became practical when people realised neural network training is mostly matrix multiplication.

## Derivatives and gradients

The **derivative** `f'(x)` is the slope of `f` at `x`: how much the output changes for a tiny change in input.

| Function | Derivative |
|---|---|
| `x²` | `2x` |
| `eˣ` | `eˣ` |
| `ln x` | `1/x` |
| `σ(x) = 1/(1+e⁻ˣ)` | `σ(x)(1−σ(x))` |
| `tanh x` | `1 − tanh² x` |
| `ReLU(x) = max(0, x)` | `1` if `x > 0`, else `0` |

For a function of many variables, such as a loss that depends on every weight, the **gradient** `∇L` is the vector
of partial derivatives `∂L/∂wᵢ`. It points in the direction of steepest *increase*. To minimise the loss, step in the
opposite direction. That is **gradient descent**:

```
w ← w − η ∇L(w)        (η = learning rate)
```

### The chain rule

If `y = f(g(x))` then `dy/dx = f'(g(x)) · g'(x)`. Neural networks are long chains of functions, and
**backpropagation** (chapter 6) is the chain rule applied systematically from the output back to every weight.

```mermaid
flowchart LR
  x((x)) --> g["g(x) = 3x + 1"] --> f["f(u) = u²"] --> L((L))
  L -. "dL/du = 2u" .-> f
  f -. "du/dx = 3" .-> g
  g -. "dL/dx = 2u · 3" .-> x
```

### Checking derivatives numerically

You can always estimate a derivative with finite differences: `f'(x) ≈ (f(x+ε) − f(x−ε)) / 2ε`.
This is slow but a perfect test oracle. The project's `gradientCheck` compares backprop with this estimate, and
it is the single most useful test in any hand-written neural network.

## Probability essentials

- A **probability distribution** assigns non-negative numbers that sum (or integrate) to 1.
- **Bernoulli**: a coin flip with `P(y=1) = p`. Logistic regression outputs `p`.
- **Categorical**: one of `k` outcomes with probabilities `p₁…p_k`. Softmax outputs this, and so does an LLM for the next token.
- **Gaussian (normal)**: the bell curve `N(μ, σ²)`. Used for noise, weight initialisation and many priors.
- **Conditional probability** `P(A|B)` is the probability of `A` given `B`. A classifier models `P(y | x)`.
  An LLM models `P(next token | previous tokens)`.

**Bayes' rule:** `P(A|B) = P(B|A) P(A) / P(B)`. It is the foundation of naive Bayes spam filters and of reasoning about
base rates. A 99%-accurate detector for a 1-in-10,000 event still produces mostly false alarms.

### Softmax

Softmax turns arbitrary real numbers (*logits*) into a categorical distribution:

```
softmax(z)ᵢ = exp(zᵢ) / Σⱼ exp(zⱼ)
```

Implement it by subtracting the maximum first. Otherwise `exp(1000)` overflows to `Infinity`:

```ts
export function softmax(logits: number[]): number[] {
  const max = Math.max(...logits);
  const exps = logits.map((z) => Math.exp(z - max));
  const sum = exps.reduce((s, x) => s + x, 0);
  return exps.map((e) => e / sum);
}
```

LLM sampling parameters such as *temperature* divide the logits before the softmax: low temperature sharpens the
distribution, high temperature flattens it (Book 02).

### Likelihood and cross-entropy

Given a model that outputs probabilities, the **likelihood** of the data is the product of the probabilities it
assigned to the true labels. Products of many small numbers underflow, so we take logs and negate them. That gives
the **negative log-likelihood**, also called **cross-entropy loss**:

```
L = −(1/n) Σᵢ log p_model(yᵢ | xᵢ)
```

Training classifiers and LLMs means minimising this quantity. An LLM's reported *perplexity* is `exp(L)`, roughly
"how many tokens the model is choosing between on average".

## Statistics for preprocessing

- **Mean** `μ = (1/n) Σ xᵢ`; **variance** `σ² = (1/n) Σ (xᵢ − μ)²`; **standard deviation** `σ`.
- **Standardisation (z-score):** `x' = (x − μ) / σ`. Features with very different scales (square feet ≈ 2,000 vs
  bedrooms ≈ 3) make gradient descent zig-zag. Standardising puts every feature on a comparable scale.

```ts
export class StandardScaler {
  private means: number[] = [];
  private stds: number[] = [];
  fit(X: number[][]): this { /* compute per-column mean and std on TRAINING data */ return this; }
  transform(X: number[][]): number[][] {
    return X.map((row) => row.map((x, j) => (x - this.means[j]!) / this.stds[j]!));
  }
}
```

> **Data leakage warning.** Fit the scaler on the training set only, then transform the test set with the *training*
> statistics. Fitting on all data lets test-set information leak into training and inflates your scores.

## Key takeaways

- The dot product is everywhere: linear models, neurons, attention, similarity search.
- Shapes must line up: `(m × k)(k × n)`. Validate shapes and fail loudly.
- Gradient descent follows `−∇L`; backpropagation is the chain rule; finite differences verify it.
- Softmax + cross-entropy is the standard way to output and train probabilities, from logistic regression to LLMs.
