# From Deep Learning to Large Language Models

This chapter bridges to Book 02. It shows that an LLM is built from the same parts you have implemented:
vectors, dot products, softmax, cross-entropy, backpropagation and Adam, scaled up enormously.

## Language modelling as classification

An LLM is a classifier that answers one question over and over: *given the tokens so far, what is the
probability distribution of the next token?*

```
P(token_t | token_1, …, token_{t−1})
```

- Inputs: previous tokens, each turned into a vector by an **embedding** lookup table.
- Model: a deep **transformer** network.
- Output: logits over the vocabulary → softmax → a categorical distribution.
- Loss: cross-entropy against the actual next token, which is the same loss as chapter 4.
- Training: backpropagation + AdamW over trillions of tokens.

```mermaid
flowchart LR
  T["'The cat sat on the'"] --> TOK[Tokenizer<br/>text → token IDs]
  TOK --> EMB[Embedding lookup<br/>IDs → vectors]
  EMB --> TR[Transformer blocks ×N<br/>attention + MLP + residual + norm]
  TR --> LOG[Linear layer → logits<br/>one per vocabulary token]
  LOG --> SM[Softmax]
  SM --> P["P('mat') = 0.41<br/>P('floor') = 0.18 …"]
```

## Generation is a loop

Text generation repeatedly samples a token from the predicted distribution and appends it to the input:

```ts
// Conceptual pseudo-code — real models run on GPUs with a KV cache
async function generate(model: LM, prompt: number[], maxTokens: number): Promise<number[]> {
  const tokens = [...prompt];
  for (let i = 0; i < maxTokens; i++) {
    const probs = softmax(model.logits(tokens));
    const next = sample(probs);          // greedy = argmax; or sample with temperature/top-p
    if (next === EOS) break;
    tokens.push(next);
  }
  return tokens;
}
```

This explains several properties you'll meet as an engineer:

- **Cost scales with tokens:** every output token is one forward pass, which is why output tokens cost more than input tokens.
- **Latency:** *time to first token* covers processing the prompt; then tokens stream one at a time.
- **No hidden database:** knowledge lives in the weights and in what you put in the context window. That is the
  motivation for retrieval-augmented generation (Book 05).
- **Hallucination:** the model always produces *some* plausible next token, even when it doesn't know.

## Why scale changed everything

From roughly 2018 to the present, researchers found that language-model loss falls predictably as you increase
parameters, data and compute together (**scaling laws**). Capabilities such as in-context learning, multi-step
reasoning and tool use emerged and improved with scale and better training data.

| Concept from this book | At LLM scale |
|---|---|
| Weights `W` | Hundreds of billions of parameters |
| Mini-batch SGD/Adam | AdamW across thousands of accelerators |
| Softmax output | ~100k-token vocabulary |
| Cross-entropy | Next-token prediction loss (perplexity) |
| Overfitting control | Massive, de-duplicated, filtered datasets |
| Fine-tuning | Supervised fine-tuning + RL from human/AI feedback |

## From a pre-trained model to an assistant

1. **Pre-training:** next-token prediction on a broad corpus. The result is a powerful text *continuer*, not an assistant.
2. **Supervised fine-tuning (SFT):** train on example conversations showing the desired behaviour.
3. **Reinforcement learning from feedback:** optimise the model towards responses that people (or a guiding set
   of principles, as in Anthropic's Constitutional AI) prefer, for helpfulness, honesty and harmlessness.
4. **Tool use and agents:** train and prompt the model to emit structured calls to external functions (Books 03 and 09).

## Embeddings: the bridge to search

The embedding layer and the internal activations of language models place semantically similar text close
together in vector space. Dedicated **embedding models** are trained so that the cosine similarity of two text
vectors reflects their semantic similarity. Combine that with the nearest-neighbour ideas from chapter 5 and you
get semantic search and RAG (Books 05–06).

## What you now understand

- Why LLM APIs bill by input and output tokens.
- Why a model can be confidently wrong (it always outputs a distribution) and why grounding helps.
- Why context windows exist (attention cost grows with sequence length; Book 02).
- Why "temperature" changes behaviour (it reshapes the softmax).
- Why embeddings enable search (geometry of learned representations).

## Key takeaways

- An LLM is a next-token classifier: embeddings → transformer → softmax, trained with cross-entropy and AdamW.
- Generation is a sampling loop; cost and latency scale with tokens.
- Assistant behaviour comes from fine-tuning and reinforcement learning on top of pre-training.
