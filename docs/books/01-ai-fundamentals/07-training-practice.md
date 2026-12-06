# Training in Practice: Data, Generalisation and Regularisation

Knowing the algorithms is half the job. The other half is the discipline that makes results trustworthy:
how you split data, how you detect overfitting, and how you avoid fooling yourself.

## Generalisation is the goal

A model is useful only if it performs well on data it has **never seen**. Training error measures memorisation;
held-out error measures generalisation.

### Train / validation / test

| Split | Used for | Typical size |
|---|---|---|
| Training | Fitting parameters | 60–80% |
| Validation | Choosing hyper-parameters, early stopping, model selection | 10–20% |
| Test | One final, unbiased estimate | 10–20% |

Touch the test set once, at the end. If you tune against it, it becomes another validation set and your reported
performance is optimistic.

```ts
const { XTrain, yTrain, XTest, yTest } = trainTestSplit(X, y, 0.2, /* seed */ 7);
const scaler = new StandardScaler().fit(XTrain);      // fit on TRAIN only
const model = new LinearRegression().fitNormalEquation(scaler.transform(XTrain), yTrain);
const testR2 = r2(yTest, model.predict(scaler.transform(XTest)));
```

### Cross-validation

With little data, a single split is noisy. **k-fold cross-validation** trains `k` times, each time holding out a
different fold, and averages the scores. The project's `kFoldIndices(n, k)` produces the folds.

### Splits that respect reality

- **Time series:** split by time (train on the past, test on the future). Random splits leak the future.
- **Grouped data:** if a user has many rows, keep all of that user's rows in one split. Otherwise the model memorises users.
- **Near-duplicates:** de-duplicate before splitting, or the "unseen" test examples were effectively seen.

## Underfitting vs overfitting

```mermaid
flowchart LR
  U["Underfitting<br/>high bias<br/>train error high<br/>val error high"] --> G["Good fit<br/>train ≈ val, both low"] --> O["Overfitting<br/>high variance<br/>train error low<br/>val error high"]
```

| Diagnosis | Remedies |
|---|---|
| Underfitting | More capacity (features, layers, units), train longer, reduce regularisation |
| Overfitting | More data, data augmentation, regularisation (L2, dropout), early stopping, simpler model |

**Learning curves** (error against training-set size) show which regime you're in. If validation error keeps
falling as data grows, more data will help. If train and validation have both plateaued at a high error, you need
a better model or better features.

## Regularisation techniques

- **L2 / weight decay:** penalise large weights (`l2` option in every model in the project).
- **L1:** sparsity and feature selection.
- **Dropout:** randomly zero activations during training so units can't co-adapt. It is a cheap ensemble.
- **Early stopping:** stop when validation loss stops improving (exercise 2).
- **Data augmentation:** create label-preserving variations, such as flipped images or paraphrased text.
- **Normalisation layers** (batch/layer norm) stabilise training and have a mild regularising effect.

## Hyper-parameter tuning

1. Start with known-good defaults (Adam, `lr = 1e-3`, a moderate network size).
2. Tune the learning rate first, on a log scale (1e-4, 3e-4, 1e-3, 3e-3, ...).
3. Use random search over grid search for more than two hyper-parameters; Bayesian optimisation for expensive models.
4. Fix seeds and change one thing at a time when debugging.

## Data quality beats model cleverness

In practice, most performance gains come from data:

- **Label noise:** audit a sample of labels. 5% wrong labels can cap your accuracy.
- **Class imbalance:** re-weight the loss, re-sample, adjust thresholds, and use appropriate metrics.
- **Missing values:** impute (mean/median/model-based) and add an "is missing" indicator feature.
- **Categorical features:** one-hot encoding (the project's `oneHot`) or learned embeddings for high cardinality.
- **Feature leakage:** a feature that wouldn't be available at prediction time ("refund_issued" when predicting
  fraud) produces amazing offline scores and a useless model.

## Reproducibility checklist

- [ ] Seeded random number generators (the project's `Rng`).
- [ ] Versioned data snapshot and preprocessing code.
- [ ] Logged hyper-parameters, metrics and environment (library versions).
- [ ] A baseline, such as "predict the mean" or "predict the majority class". A model must beat it to be worth anything.

## Model monitoring in production

Models degrade silently when the world changes:

- **Data drift:** the input distribution shifts (new product line, new customer segment).
- **Concept drift:** the relationship between inputs and outputs changes (fraudsters adapt).

Monitor input feature distributions, prediction distributions and, when labels arrive, live accuracy. Retrain on a
schedule or when drift is detected. Book 11 applies the same thinking to LLM systems, where "drift" includes
provider model updates and changing user prompts.

## Key takeaways

- Fit on train, tune on validation, report on test, once.
- Diagnose under- vs overfitting from train and validation curves, then apply the matching remedy.
- Data quality, leakage-free features and honest splits matter more than the choice of algorithm.
