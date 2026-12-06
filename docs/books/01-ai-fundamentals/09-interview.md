# Interview Questions and Answers

Answers are deliberately concise, the length you'd give in an interview, with the key insight first.

## Fundamentals

**1. What is the difference between AI, ML and deep learning?**
AI is the goal of intelligent behaviour. ML is a family of methods that learn behaviour from data instead of
hand-written rules. Deep learning is ML with multi-layer neural networks that learn their own features. LLMs are
deep learning models (transformers).

**2. Parameters vs hyper-parameters?**
Parameters (weights, biases) are learned during training. Hyper-parameters (learning rate, layers, regularisation
strength, `k`) are chosen before training and tuned on a validation set.

**3. Supervised vs unsupervised vs reinforcement learning — give an example of each.**
Supervised: predict house prices from labelled sales. Unsupervised: cluster support tickets by topic. Reinforcement:
learn a policy from rewards, e.g. RLHF to make an LLM more helpful.

**4. Explain the bias–variance trade-off.**
Error = bias² + variance + irreducible noise. Simple models underfit (high bias). Flexible models can fit noise
(high variance). Regularisation, more data and model selection balance the two.

## Optimisation

**5. How does gradient descent work, and what happens if the learning rate is too high?**
It repeatedly moves parameters against the gradient of the loss. Too high a learning rate overshoots the minimum,
so the loss oscillates or diverges to NaN. Too low converges slowly.

**6. Batch vs mini-batch vs stochastic gradient descent?**
Batch uses all data per step (accurate, slow). Stochastic uses one example (noisy, cheap). Mini-batch uses 16–1024
examples, which balances gradient quality against hardware efficiency and is the standard.

**7. Why do we standardise features?**
So features on different scales don't distort the loss surface. Gradient descent then converges faster and
regularisation treats features fairly. Fit the scaler on training data only.

**8. Why is Adam popular?**
It combines momentum (a smoothed gradient direction) with per-parameter adaptive step sizes (RMS scaling) plus bias
correction. It works well with little tuning. AdamW decouples weight decay and is standard for transformers.

## Models

**9. Why use cross-entropy instead of MSE for classification?**
Cross-entropy is the negative log-likelihood of a probabilistic classifier. Combined with sigmoid/softmax its gradient
is simply `p − y`, giving strong gradients when the model is confidently wrong. MSE on sigmoid outputs saturates and
learns slowly.

**10. Why can't logistic regression solve XOR?**
Its decision boundary is a single hyperplane, and XOR's classes are not linearly separable. You need feature
engineering (`x₁x₂`) or a hidden layer.

**11. What does backpropagation compute, and why is it efficient?**
The gradient of the loss with respect to every parameter, using the chain rule from output to input and reusing the
forward-pass activations. Its cost is about twice a forward pass, independent of the number of parameters.

**12. What causes vanishing gradients and how do you fix them?**
Repeated multiplication by small derivatives (saturating sigmoid/tanh) in deep networks. Fixes: ReLU-family
activations, residual connections, normalisation layers, proper initialisation.

**13. Why not initialise all weights to zero?**
Every neuron in a layer would receive identical gradients and stay identical (symmetry), so the layer behaves like
one neuron. Use random initialisation scaled by fan-in (He/Xavier).

## Evaluation

**14. Your fraud model has 99.5% accuracy. Is it good?**
Not necessarily. If fraud is 0.5% of transactions, predicting "never fraud" scores 99.5%. Look at precision, recall,
F1, PR-AUC and the confusion matrix, and compare to a baseline.

**15. Precision vs recall — when do you favour each?**
Favour recall when missing a positive is costly (disease screening, security alerts). Favour precision when false
alarms are costly (auto-actions, user-facing blocks). Choose the threshold from the business cost of each error.

**16. What does ROC AUC mean intuitively?**
The probability that a random positive example is scored higher than a random negative one. 0.5 is chance, 1.0 is
perfect ranking. It is threshold-independent.

**17. What is data leakage? Give two examples.**
Information unavailable at prediction time influencing training: fitting the scaler on all data before splitting,
or using a feature like "chargeback_filed" to predict fraud. It inflates offline metrics and fails in production.

**18. How do you know whether more data will help?**
Plot learning curves. If validation error is still decreasing as training size grows and the train/val gap is
large (high variance), more data helps. If both errors plateau high, improve the model or features instead.

## Applied

**19. When would you choose a classical model over an LLM?**
Tabular data, strict latency/cost limits, explainability requirements, or abundant labelled data for a narrow task.
Gradient-boosted trees or logistic regression are often cheaper, faster and better there.

**20. How is an LLM related to the classifiers in this book?**
It is a softmax classifier over the vocabulary, predicting the next token, trained with cross-entropy and AdamW via
backpropagation, using a transformer to compute the logits from token embeddings.
