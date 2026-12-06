# Preface: How to Use This Book

This is the first of twelve books in the *AI Engineering Mastery* series. It is written for experienced software
engineers who know TypeScript, Node.js and web frameworks well, and who want to understand the machinery behind
modern AI rather than treat it as a black box.

You will not need a mathematics degree. You need to be comfortable reading a formula slowly and turning it into code.
Every formula in this book has a TypeScript implementation in the companion project
`01-ai-fundamentals/`, and every implementation is covered by tests you can run in seconds.

## What you will learn

| Chapter | Topic | Project file |
|---|---|---|
| 1 | What AI, ML and deep learning actually are | — |
| 2 | The math toolkit: vectors, matrices, derivatives, probability | `src/math/linalg.ts` |
| 3 | Linear regression and gradient descent | `src/models/linear-regression.ts` |
| 4 | Classification and evaluation metrics | `src/models/logistic-regression.ts`, `src/metrics.ts` |
| 5 | Unsupervised learning: clustering and dimensionality | `src/models/kmeans.ts` |
| 6 | Neural networks and backpropagation | `src/models/neural-network.ts` |
| 7 | Training in practice: data, overfitting, regularisation | `src/data/preprocessing.ts` |
| 8 | From deep learning to large language models | bridge to Book 02 |
| 9–11 | Interview questions, exercises with solutions, references | — |

## The study loop

1. Read a chapter end to end without stopping to code.
2. Open the matching file in the project and read the implementation side by side with the chapter.
3. Run `npm test` and `npm run demo`, then change a hyper-parameter and predict the effect *before* you rerun.
4. Do the exercises at the end of the book. Check yourself against the solutions only after a real attempt.

> **Tip.** The fastest way to understand an algorithm is to break it on purpose. Set the learning rate to 10, remove
> the hidden layer, or forget to standardise features, and watch what fails. The project's tests and error messages
> are designed to make those failures easy to read.

## Conventions

- Vectors are bold-free lowercase (`x`, `w`); matrices uppercase (`X`, `W`). In code they are `number[]` and `number[][]`.
- `ŷ` ("y-hat") is a prediction; `y` is the true label.
- `n` is the number of examples, `d` the number of features.
- Code listings are TypeScript unless marked otherwise. Imports use `.js` extensions because the projects are native ES modules.
