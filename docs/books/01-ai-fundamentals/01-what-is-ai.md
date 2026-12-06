# What AI, Machine Learning and Deep Learning Are

## Three nested ideas

**Artificial intelligence (AI)** is the broad goal: systems that do things we'd call intelligent if a person did them.
These include perceiving, reasoning, planning, using language and acting. It covers everything from 1960s rule-based expert systems to today's agents.

**Machine learning (ML)** is a subset of AI. Instead of writing rules by hand, you write a *learning algorithm*
that infers the rules from examples. A spam filter that learns from labelled emails is ML. A spam filter
built on a hand-written regex list is not.

**Deep learning (DL)** is a subset of ML that uses neural networks with many layers. It learns its own internal
representations (features) from raw data such as pixels, audio samples or tokens of text.

```mermaid
flowchart TB
  subgraph AI[Artificial Intelligence]
    RULES[Rule-based systems<br/>search, planning, expert systems]
    subgraph ML[Machine Learning]
      CLASSIC[Classical ML<br/>linear models, trees, SVMs, k-means]
      subgraph DL[Deep Learning]
        CNN[CNNs - vision]
        RNN[RNNs - sequences]
        TR[Transformers - LLMs like Claude]
      end
    end
  end
```

Large language models (LLMs) such as Claude are deep learning models, specifically transformers, trained on huge
text corpora. Every concept in this book shows up inside them, at enormous scale.

## Traditional programming vs machine learning

| | Traditional programming | Machine learning |
|---|---|---|
| Input | Data + rules (code) | Data + expected answers |
| Output | Answers | Rules (a trained model) |
| Change behaviour by | Editing code | Changing data / retraining |
| Fails when | Rules miss a case | Data doesn't represent reality |
| Testing | Deterministic unit tests | Statistical evaluation on held-out data |

As an engineer, the biggest mental shift is the last row. A model is never "correct". It has an error rate on a
distribution of inputs. Your job is to measure that error honestly and decide whether it is acceptable.

## The three main learning paradigms

### Supervised learning

You have input–output pairs `(x, y)` and want a function `f` such that `f(x) ≈ y` for new inputs.

- **Regression:** `y` is a number (house price, latency in ms, demand next week).
- **Classification:** `y` is a category (spam/ham, bug severity, intent of a support ticket).

Most production ML is supervised. LLM *pre-training* is also supervised in disguise. The "label" for every
position in a text is simply the next token, so the internet provides trillions of free labelled examples. This
is called **self-supervised learning**.

### Unsupervised learning

You only have inputs `x` and want to find structure, such as clusters of similar customers, a low-dimensional
projection for visualisation, or anomalies. Embeddings (Book 06) are closely related: they place similar items
near each other in vector space.

### Reinforcement learning (RL)

An agent takes actions in an environment and receives rewards. It learns a *policy* that maximises long-term
reward. RL from human or AI feedback (RLHF / RLAIF) is how raw language models are turned into helpful,
harmless assistants (Book 02, chapter "Training LLMs").

## The machine learning workflow

```mermaid
flowchart LR
  P[1 Define the problem<br/>and success metric] --> D[2 Collect & label data]
  D --> E[3 Explore & clean]
  E --> F[4 Feature engineering<br/>& preprocessing]
  F --> T[5 Train candidate models]
  T --> V[6 Evaluate on validation data]
  V -->|not good enough| F
  V --> S[7 Final test on held-out set]
  S --> DEP[8 Deploy & monitor]
  DEP -->|drift detected| D
```

Step 1 is where most projects fail. "Use AI to improve support" is not a problem statement. "Route incoming tickets
to the right team with ≥ 90% precision so that misrouted tickets drop by half" is one. A precise metric tells you
what data you need, which model family fits, and when you're done.

## What a "model" is in code

A trained model is a function plus parameters:

```ts
// A linear model is literally this:
interface LinearModel {
  weights: number[]; // learned
  bias: number;      // learned
}
const predict = (m: LinearModel, x: number[]) =>
  x.reduce((sum, xi, i) => sum + xi * m.weights[i]!, m.bias);
```

*Training* means searching for parameter values that make predictions good on the training data. *Inference* means
calling `predict` with those fixed parameters. Claude is the same idea with hundreds of billions of parameters and a
far more complex `predict`.

## Parameters vs hyper-parameters

- **Parameters** are learned by training: weights and biases.
- **Hyper-parameters** are chosen by you before training: learning rate, number of layers, epochs,
  regularisation strength, `k` in k-means.

You tune hyper-parameters by trying values and comparing **validation** performance. Comparing on the test set
"uses up" the test set and makes your final estimate optimistic.

## Where classical ML still wins

LLMs get the headlines, but classical models are still the right choice when:

- the data is **tabular** (rows and columns from a database). Gradient-boosted trees usually beat neural networks here;
- you need **millisecond latency** at very low cost;
- you need **explainability** (a linear model's weights are directly interpretable);
- you have **little data** but good features.

A mature AI engineer reaches for the simplest model that meets the metric. Often that's an LLM call. Sometimes
it's logistic regression on three well-chosen features.

## Key takeaways

- AI ⊃ ML ⊃ deep learning ⊃ transformers ⊃ LLMs.
- ML learns rules from data; it is evaluated statistically, never proven correct.
- Supervised, unsupervised and reinforcement learning are the three paradigms; LLMs use all three.
- A model is a function plus learned parameters; hyper-parameters are your design choices.
