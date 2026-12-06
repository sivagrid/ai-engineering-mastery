# 01 · AI Fundamentals — Machine Learning from Scratch

> Companion to **Book 01: AI and Machine Learning Fundamentals** (`docs/pdf/01-AI-Fundamentals.pdf`).

## Problem statement

ML libraries hide the mechanics that every later topic depends on. Embeddings, transformers, RAG and agents all
use the same building blocks: vectors, gradients, loss functions, probabilities. This project implements those blocks
in plain TypeScript, with no ML libraries, so you can step through every line in a debugger.

## Learning objectives

After finishing you can:

1. Implement linear regression two ways (normal equation and gradient descent) and explain when to use each.
2. Train a logistic-regression classifier and pick a decision threshold using precision/recall.
3. Cluster unlabeled data with k-means++ and choose *k* with the elbow method.
4. Build a multi-layer perceptron with backpropagation, check its gradients numerically, and compare SGD with Adam.
5. Avoid data leakage (scaler fitted only on training data) and evaluate on held-out data.

## Architecture

```mermaid
flowchart LR
  subgraph data[data/]
    CSV[housing.csv]
    GEN[synthetic generators<br/>linear · blobs · moons · XOR]
  end
  subgraph prep[preprocessing]
    SPLIT[trainTestSplit / kFold]
    SCALE[StandardScaler]
  end
  subgraph models[models/]
    LR[LinearRegression]
    LOG[LogisticRegression]
    KM[kMeans]
    NN[NeuralNetwork<br/>backprop · SGD · Adam]
  end
  MATH[math/linalg + seeded Rng] --> models
  data --> prep --> models --> MET[metrics<br/>MSE · R² · precision · recall · F1 · AUC]
```

## Technology stack

| Tool | Why |
|---|---|
| TypeScript 6 (strict) | Same language you use daily; types document shapes |
| Vitest | Fast tests, native ESM + TS |
| tsx | Run TypeScript demos without a build step |
| Python + scikit-learn (optional) | Cross-check results in `python/` |

## Folder structure

```
01-ai-fundamentals/
├── data/housing.csv            # 80-row synthetic housing dataset (sqft, bedrooms, age, distance -> price)
├── python/compare_with_sklearn.py   # optional cross-check (not run in authoring env)
├── src/
│   ├── math/linalg.ts          # vectors, matrices, solve(), softmax, sigmoid
│   ├── math/random.ts          # seeded RNG (reproducible experiments)
│   ├── data/datasets.ts        # synthetic datasets + CSV loader
│   ├── data/preprocessing.ts   # StandardScaler, trainTestSplit, oneHot, kFold
│   ├── metrics.ts              # regression + classification metrics
│   ├── models/                 # linear, logistic, kmeans, neural network
│   └── demos/                  # runnable experiments
└── test/                       # 21 unit tests
```

## Environment configuration

No configuration or API keys needed. `.env.example` is provided for consistency only.

## Installation & running

```bash
cd 01-ai-fundamentals
npm install          # or `npm install` once at repo root
npm test             # 21 tests
npm run typecheck
npm run demo         # all demos
npm run demo:nn      # just the neural network demo
```

## Example output (`npm run demo`, abbreviated)

```
=== Linear regression on data/housing.csv (target: price_k) ===
GD loss: first 63325.2 -> last 111.2 after 2178 epochs
Test R²: 0.992   Test MAE: 9.5k

=== Logistic regression on overlapping blobs ===
ROC AUC: 0.976
threshold  accuracy  precision  recall  f1
      0.3     0.911      0.882   0.957  0.918
      0.5     0.900      0.913   0.894  0.903
      0.7     0.889      0.930   0.851  0.889

=== k-means on 4 Gaussian blobs ===
  k=3  inertia=  1093.3
  k=4  inertia=   333.3   <- the elbow
  k=5  inertia=   296.2

=== XOR: linear model vs neural network ===
logistic regression accuracy: 0.5
neural network accuracy:      1

=== Two moons ===
sgd  loss 0.310 -> 0.017 | train acc 0.995 | test acc 0.956
adam loss 0.249 -> 0.004 | train acc 1.000 | test acc 0.967
```

Expected outputs are deterministic because every random step uses the seeded `Rng`.

## Key design decisions

- **Plain arrays, not typed arrays or a tensor library.** Readability beats speed here; the datasets are tiny.
- **Seeded RNG everywhere.** You can't compare experiments if `Math.random()` changes the result each run.
- **Gradient check test.** Backprop bugs are silent (the network still "trains", just badly). Finite differences catch them.
- **Divergence detection.** Training throws a clear error when the loss becomes `NaN`/`Infinity`, which is what happens when the learning rate is too high.

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `Training diverged at epoch N` | Learning rate too high, or features not standardised. Use `StandardScaler`, lower `learningRate`. |
| `solve: matrix is singular` | Duplicate/collinear features in the normal equation. Remove a column or add `l2 > 0`. |
| Neural net stuck at ~50% accuracy | Try `activation: "tanh"`, more hidden units, Adam, or more epochs. Check labels are `0..k-1`. |
| `Cannot find module ... .js` | Imports use `.js` extensions (NodeNext ESM). Keep them when adding files. |

## Exercises

1. **Polynomial features:** add `x²` features to `makeLinear` data generated from a quadratic and show the R² improvement.
2. **Early stopping:** split off a validation set inside `NeuralNetwork.train` and stop when validation loss rises for 10 epochs.
3. **Multiclass logistic regression:** generalise `LogisticRegression` to softmax with *k* classes; test on 3 blobs.
4. **Learning-rate schedule:** add step decay (`lr *= 0.5` every 50 epochs) and compare convergence curves.
5. **Silhouette score:** implement it in `metrics.ts` and compare with the elbow choice of *k*.
6. **Export loss curves to CSV** and plot them in a spreadsheet.

Solutions sketches for 1–4 are in Book 01, chapter "Exercises and Solutions".

## Further reading

See Book 01 references, or Andrew Ng's Machine Learning Specialization and *Dive into Deep Learning* (d2l.ai).
