# Neural Networks and Backpropagation

## The artificial neuron

A neuron computes a weighted sum of its inputs, adds a bias and applies a non-linear **activation function**:

```
a = φ(w · x + b)
```

With `φ = sigmoid`, a single neuron *is* logistic regression. The power comes from stacking neurons into layers.

## Layers and the multi-layer perceptron (MLP)

A layer with weight matrix `W ∈ ℝ^(out × in)` and bias `b ∈ ℝ^out` maps `a_prev` to `φ(W a_prev + b)`. An MLP chains
layers: input → hidden → hidden → output.

```mermaid
flowchart LR
  subgraph Input
    x1((x₁))
    x2((x₂))
  end
  subgraph Hidden1[Hidden layer 1 · ReLU]
    h1((h₁))
    h2((h₂))
    h3((h₃))
  end
  subgraph Hidden2[Hidden layer 2 · ReLU]
    g1((g₁))
    g2((g₂))
  end
  subgraph Output[Output · softmax]
    o1((p₀))
    o2((p₁))
  end
  x1 --> h1 & h2 & h3
  x2 --> h1 & h2 & h3
  h1 & h2 & h3 --> g1 & g2
  g1 & g2 --> o1 & o2
```

### Why non-linearity is essential

Without activation functions, `W₂(W₁x) = (W₂W₁)x`, which is still a linear model, however many layers you stack.
The non-linearity lets each layer bend the space so the next layer can draw straight boundaries in the transformed
space. That's how one hidden layer solves XOR. The **universal approximation theorem** says a wide enough network
with one hidden layer can approximate any continuous function. Depth makes such representations far more efficient.

### Activation functions

| Activation | Formula | Notes |
|---|---|---|
| Sigmoid | `1/(1+e⁻ᶻ)` | Saturates, so gradients vanish; mostly used for binary outputs and gates |
| Tanh | `(eᶻ−e⁻ᶻ)/(eᶻ+e⁻ᶻ)` | Zero-centred; still saturates |
| ReLU | `max(0, z)` | Default for hidden layers; cheap; "dead" units possible |
| GELU / SiLU | smooth ReLU variants | Used in transformers (GPT/Claude-style models use GELU-family or SwiGLU) |
| Softmax | `eᶻⁱ/Σeᶻʲ` | Output layer for multiclass probabilities |

## Forward pass

```ts
private forward(x: Vector): ForwardCache {
  const zs: Vector[] = [];
  const as: Vector[] = [x];
  this.layers.forEach((layer, l) => {
    const input = as[l]!;
    const z = layer.W.map((row, i) => row.reduce((s, w, j) => s + w * input[j]!, layer.b[i]!));
    zs.push(z);
    const isOutput = l === this.layers.length - 1;
    as.push(isOutput ? softmax(z) : z.map(act[this.activation].f));
  });
  return { zs, as };   // cache everything: backprop needs it
}
```

## Backpropagation

We need `∂L/∂W` and `∂L/∂b` for every layer. Backprop computes them in one backward sweep using the chain rule,
reusing the values cached in the forward pass.

Define the **error signal** of a layer as `δ = ∂L/∂z` (the gradient of the loss with respect to its pre-activations).

1. **Output layer** (softmax + cross-entropy): `δ_L = p − onehot(y)`.
2. **Weights and biases of layer l:** `∂L/∂W_l = δ_l · a_(l−1)ᵀ` and `∂L/∂b_l = δ_l`.
3. **Propagate back:** `δ_(l−1) = (W_lᵀ δ_l) ⊙ φ'(z_(l−1))`, where `⊙` is element-wise multiplication.

```mermaid
flowchart RL
  L[Loss] -- "δ_L = p − y" --> O[Output layer]
  O -- "δ = Wᵀδ ⊙ φ'(z)" --> H2[Hidden 2]
  H2 -- "δ = Wᵀδ ⊙ φ'(z)" --> H1[Hidden 1]
  O -. "∂L/∂W = δ·aᵀ" .-> GO[(grad W_out)]
  H2 -. "∂L/∂W = δ·aᵀ" .-> G2[(grad W₂)]
  H1 -. "∂L/∂W = δ·aᵀ" .-> G1[(grad W₁)]
```

```ts
let delta = as[L]!.map((p, i) => p - (i === label ? 1 : 0));
for (let l = L - 1; l >= 0; l--) {
  const input = as[l]!;
  for (let i = 0; i < delta.length; i++) {
    grads[l]!.b[i] = delta[i]!;
    for (let j = 0; j < input.length; j++) grads[l]!.W[i]![j] = delta[i]! * input[j]!;
  }
  if (l > 0) {
    const W = this.layers[l]!.W;
    delta = input.map((a, j) => {
      let s = 0;
      for (let i = 0; i < delta.length; i++) s += W[i]![j]! * delta[i]!;
      return s * act[this.activation].df(zs[l - 1]![j]!, a);
    });
  }
}
```

The cost of backprop is about twice the cost of the forward pass, whatever the number of parameters. That's why
training billion-parameter models is possible at all. Frameworks such as PyTorch and JAX implement this
automatically (*autodiff*). Writing it once by hand is how you understand what they do.

### Verify with a gradient check

```ts
const net = new NeuralNetwork({ layers: [3, 5, 4, 3], activation: "tanh", seed: 4 });
expect(gradientCheck(net, [0.3, -0.7, 0.2], 2)).toBeLessThan(1e-4);
```

## Weight initialisation

Initialise all weights to zero and every neuron in a layer computes the same thing forever (symmetry). Initialise
them too large and activations explode; too small and they vanish. Standard schemes scale by fan-in:

- **He initialisation** for ReLU: `N(0, 2/fan_in)`.
- **Xavier/Glorot** for tanh/sigmoid: `N(0, 1/fan_in)` (or the fan-in + fan-out variant).

## Optimisers

| Optimiser | Update | Notes |
|---|---|---|
| SGD | `w −= η g` | Simple; needs a tuned learning rate and schedule |
| Momentum | `v = βv + g; w −= ηv` | Smooths noisy gradients and speeds through ravines |
| RMSProp | scale `η` by a running RMS of gradients | Per-parameter adaptive steps |
| **Adam** | momentum + RMSProp + bias correction | Default for most deep learning; AdamW adds decoupled weight decay (used for LLMs) |

```ts
m = β1·m + (1−β1)·g          // first moment (mean)
v = β2·v + (1−β2)·g²         // second moment (uncentred variance)
w −= η · (m/(1−β1ᵗ)) / (√(v/(1−β2ᵗ)) + ε)
```

The project's demo shows Adam reaching lower loss than SGD on two moons in the same number of epochs.

## Problems you will meet

- **Vanishing gradients:** saturating activations multiply many numbers below 1 together. Fix with ReLU, residual
  connections and normalisation layers.
- **Exploding gradients:** fix with gradient clipping, careful initialisation, normalisation and a lower learning rate.
- **Dead ReLUs:** units stuck outputting zero. Fix with Leaky ReLU, a lower learning rate or good initialisation.

## Architectures beyond the MLP

| Architecture | Inductive bias | Typical use |
|---|---|---|
| CNN (convolutional) | Local patterns, translation invariance | Images, audio |
| RNN / LSTM / GRU | Sequential state | Older sequence models |
| Transformer | Attention over all positions | Language, code, vision, audio: the basis of LLMs |
| Autoencoder | Compress then reconstruct | Representation learning, anomaly detection |

Two components from deep networks are critical in transformers: **residual connections**
(`output = x + f(x)`, which give gradients a highway back through the network) and **layer normalisation** (re-centres
and rescales activations at each layer). Book 02 builds the transformer from these pieces.

## Key takeaways

- A neural network is a stack of `φ(Wx + b)` layers; the non-linearity is what makes depth useful.
- Backprop = chain rule with cached forward values; always verify it with a gradient check.
- Initialise by fan-in, prefer Adam(W), watch for vanishing/exploding gradients.
