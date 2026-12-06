# Classification and Evaluation Metrics

## From regression to probabilities

For a yes/no question ("is this transaction fraudulent?") we want `P(y = 1 | x)`, a number in `[0, 1]`.
Logistic regression takes the linear score `z = w·x + b` (the **logit**) and squashes it with the sigmoid:

```
p = σ(z) = 1 / (1 + e^(−z))
```

Large positive `z` gives `p` near 1, large negative `z` gives `p` near 0, and `z = 0` gives exactly 0.5. The set of
points where `z = 0` is a straight line (a hyperplane in `d` dimensions): the **decision boundary**.

## Cross-entropy loss

MSE on probabilities gives a non-convex, slow-learning objective. Instead we use binary cross-entropy (log loss):

```
L = −(1/n) Σᵢ [ yᵢ log pᵢ + (1 − yᵢ) log(1 − pᵢ) ]
```

Being confidently wrong is punished heavily. Predicting `p = 0.01` when `y = 1` costs `−log 0.01 ≈ 4.6`.

The gradient has a remarkably simple form:

```
∂L/∂z = p − y      ⇒   ∂L/∂wⱼ = (1/n) Σᵢ (pᵢ − yᵢ) xᵢⱼ
```

The same "prediction minus target" pattern appears with softmax + cross-entropy in neural networks and LLMs.

```ts
fit(X: Matrix, y: Vector, { learningRate = 0.1, epochs = 1000, l2 = 0 } = {}) {
  for (let epoch = 0; epoch < epochs; epoch++) {
    const p = this.predictProba(X);
    const gradW = zeros(d);
    let gradB = 0;
    for (let i = 0; i < n; i++) {
      const err = p[i]! - y[i]!;                 // the elegant gradient
      for (let j = 0; j < d; j++) gradW[j]! += (err * X[i]![j]!) / n;
      gradB += err / n;
    }
    for (let j = 0; j < d; j++) this.weights[j]! -= learningRate * (gradW[j]! + l2 * this.weights[j]!);
    this.bias -= learningRate * gradB;
  }
}
```

## Multiclass: softmax regression

For `k` classes, compute one logit per class `zₖ = wₖ·x + bₖ`, apply softmax, and minimise categorical
cross-entropy `−log p_true`. The gradient for logit `k` is `pₖ − 1[k = y]`. An LLM's output layer does exactly
this over a vocabulary of roughly 100,000 tokens.

## The limits of linear classifiers: XOR

| a | b | a XOR b |
|---|---|---|
| 0 | 0 | 0 |
| 0 | 1 | 1 |
| 1 | 0 | 1 |
| 1 | 1 | 0 |

No straight line separates the 1s from the 0s. The project's test `cannot solve XOR` shows logistic regression stuck
at 50–75% accuracy. Either you engineer a feature (`a·b`) or you learn features with a hidden layer (chapter 6).

## The confusion matrix

Every evaluation of a binary classifier starts with four counts:

| | Predicted positive | Predicted negative |
|---|---|---|
| **Actually positive** | True positive (TP) | False negative (FN) |
| **Actually negative** | False positive (FP) | True negative (TN) |

From these:

| Metric | Formula | Question it answers |
|---|---|---|
| Accuracy | (TP+TN)/all | How often is it right? Misleading when classes are imbalanced |
| Precision | TP/(TP+FP) | When it says "positive", how often is it right? |
| Recall (sensitivity) | TP/(TP+FN) | Of all real positives, how many did it find? |
| Specificity | TN/(TN+FP) | Of all real negatives, how many did it correctly reject? |
| F1 | 2PR/(P+R) | Harmonic mean of precision and recall |

### Why accuracy lies

If 1% of transactions are fraud, a model that always predicts "not fraud" scores 99% accuracy and catches zero
fraud. For imbalanced problems, report precision, recall, F1 and AUC.

### Choosing the threshold

The model outputs a probability; *you* choose the threshold that turns it into a decision. The logistic demo prints:

```
threshold  accuracy  precision  recall  f1
      0.3     0.911      0.882   0.957  0.918
      0.5     0.900      0.913   0.894  0.903
      0.7     0.889      0.930   0.851  0.889
```

A higher threshold gives fewer false positives (higher precision) but misses more positives (lower recall).
Pick the threshold from the **business cost** of each error type:

- Cancer screening: a missed case is catastrophic. Use a low threshold for high recall.
- Auto-closing support tickets: a wrong closure annoys customers. Use a high threshold for high precision.
- An LLM guardrail that blocks prompts: too many false positives make the product unusable. Measure both.

## ROC curve and AUC

Sweep the threshold from 1 to 0 and plot the true-positive rate (recall) against the false-positive rate
(1 − specificity). That is the ROC curve. The **area under it (AUC)** summarises ranking quality independently of
any threshold. It equals the probability that a random positive gets a higher score than a random negative:

```ts
export function rocAuc(yTrue: number[], scores: number[]): number {
  const pos = scores.filter((_, i) => yTrue[i] === 1);
  const neg = scores.filter((_, i) => yTrue[i] !== 1);
  let wins = 0;
  for (const p of pos) for (const n of neg) wins += p > n ? 1 : p === n ? 0.5 : 0;
  return wins / (pos.length * neg.length);
}
```

AUC = 0.5 is random; 1.0 is a perfect ranking. With heavy class imbalance, also look at the precision–recall curve.

## Calibration

A model is **calibrated** if, among examples it scores 0.8, about 80% are actually positive. Logistic regression is
usually well calibrated. Boosted trees and neural networks often are not. Calibration matters whenever a
probability is used as a probability: risk scores, expected cost, or "only answer when confidence > 0.9" in an
LLM pipeline.

## Other classical classifiers worth knowing

| Algorithm | Idea | Good for |
|---|---|---|
| Naive Bayes | Bayes' rule assuming independent features | Fast text baselines |
| k-nearest neighbours | Vote among the k closest training points | Small data; the basis of vector search |
| Decision trees | Learn if/else splits | Interpretable rules |
| Random forests / gradient boosting (XGBoost, LightGBM) | Ensembles of trees | **State of the art on tabular data** |
| Support vector machines | Maximum-margin boundary, kernels for non-linearity | Medium data, high dimensions |

## Key takeaways

- Logistic regression = linear score + sigmoid + cross-entropy; gradient = `(p − y)·x`.
- Linear classifiers can't solve XOR; that's the motivation for hidden layers.
- Report precision/recall/F1/AUC, not just accuracy; choose thresholds from business costs.
