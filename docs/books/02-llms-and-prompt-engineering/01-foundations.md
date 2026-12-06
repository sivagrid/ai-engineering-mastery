# Language Modeling: From N-grams to LLMs

## What a language model is

A **language model** assigns probabilities to sequences of tokens. By the chain rule of probability, any
sequence probability factors into next-token predictions:

```
P(w₁, …, w_T) = Π_t P(w_t | w₁, …, w_{t−1})
```

So "learn a language model" and "learn to predict the next token" are the same task. Everything an LLM does,
whether answering questions, writing code or calling tools, comes from repeatedly sampling the next token.

## A short history (the parts that matter for engineers)

| Era | Approach | Limitation that drove the next step |
|---|---|---|
| 1990s–2000s | **N-gram models**: count how often a word follows the previous n−1 words | No generalisation; sparse counts; tiny context |
| 2003–2013 | **Neural LMs** and **word embeddings** (word2vec, GloVe) | One vector per word regardless of context |
| 2014–2017 | **RNNs / LSTMs** with attention (seq2seq) | Sequential, so slow to train; long-range memory fades |
| 2017 | **Transformer** ("Attention Is All You Need") | — parallel training over whole sequences |
| 2018–2020 | BERT (encoder), GPT-2/3 (decoder), scaling laws | Raw models continue text, not follow instructions |
| 2022– | Instruction tuning + RLHF/RLAIF → assistants (ChatGPT, Claude) | Hallucination, context limits, tool use, cost |
| 2024– | Reasoning ("thinking") models, 1M-token contexts, agents | Ongoing |

## Encoder, decoder, encoder–decoder

```mermaid
flowchart LR
  subgraph E[Encoder-only · BERT]
    E1[Bidirectional attention] --> E2[Representations for<br/>classification, embeddings]
  end
  subgraph D[Decoder-only · GPT, Claude]
    D1[Causal attention<br/>each token sees only the past] --> D2[Next-token generation]
  end
  subgraph ED[Encoder–decoder · T5, original Transformer]
    ED1[Encode input] --> ED2[Decode output<br/>with cross-attention]
  end
```

Modern chat LLMs, including Claude, are **decoder-only**: one stack of transformer blocks with *causal* masking,
so position *t* can only attend to positions ≤ *t*. Encoder-style models remain popular for **embeddings** and
**rerankers** (Books 05–06), because bidirectional attention produces good whole-text representations.

## Key takeaways

- Next-token prediction is the whole training objective; capabilities emerge from scale and data.
- Transformers replaced RNNs because attention parallelises over the sequence.
- Chat LLMs are decoder-only; embedding and reranking models are often encoder-based.

# Tokenization

## Why not characters or words?

- **Characters:** tiny vocabulary but very long sequences. Attention cost grows with length, and meaning is spread thin.
- **Words:** short sequences, but the vocabulary explodes (inflections, typos, code identifiers, every language)
  and unseen words become `<UNK>`.
- **Sub-words** are the compromise. Frequent words get a single token and rare words split into pieces.
  `"tokenization"` might become `["token", "ization"]`.

## Byte-Pair Encoding (BPE)

BPE builds a vocabulary by repeatedly merging the most frequent adjacent pair of symbols:

1. Start with a base vocabulary of bytes (256 symbols), so *any* text is representable and there is no `<UNK>`.
2. Count all adjacent symbol pairs in the training corpus.
3. Merge the most frequent pair into a new symbol, and record the merge rule.
4. Repeat until the vocabulary reaches the target size (typically 50k–200k).

Encoding new text applies the learned merges in order. Project 05 implements BPE from scratch:

```ts
export function trainBpe(corpus: string, vocabSize: number): BpeModel {
  let words = toSymbolSequences(corpus);        // e.g. ["l","o","w","</w>"] with counts
  const merges: [string, string][] = [];
  while (256 + merges.length < vocabSize) {
    const pairs = countPairs(words);            // Map<"a b", count>
    const best = maxBy(pairs);
    if (!best || best.count < 2) break;
    merges.push(best.pair);
    words = applyMerge(words, best.pair);       // replace every "a","b" with "ab"
  }
  return { merges };
}
```

Variants: **WordPiece** (BERT) picks merges by likelihood gain; **Unigram/SentencePiece** starts large and prunes.
**Byte-level BPE** (GPT family and many modern LLMs) operates on UTF-8 bytes.

## Practical consequences for engineers

| Effect | Why it matters |
|---|---|
| ~4 characters ≈ 1 token for English prose (rough guide) | Estimating cost and context usage |
| Code, non-English text, numbers and whitespace often take **more** tokens | Budget more for code-heavy or multilingual prompts |
| Different model families use different tokenizers | Token counts are not portable; Claude's newer models changed tokenizer (Opus 4.7+) |
| Models see tokens, not letters | Character-level tasks (counting letters, reversing strings) are surprisingly hard |
| Numbers split into irregular chunks | Arithmetic in-weights is unreliable; use tools/code execution |
| Leading spaces are usually part of a token (`" the"`) | Prompt formatting changes tokenization subtly |

**Never estimate billing-grade token counts with a different model's tokenizer.** For Claude, use the token-counting
endpoint (`client.messages.countTokens(...)`, Book 03).

## Special tokens and chat templates

Chat models are trained on conversations serialised with special tokens that mark system, user and assistant turns.
APIs such as the Claude Messages API hide this: you send structured `messages` and the provider applies the
template. Tool calls, images and documents are also encoded into the sequence. That's why they consume context and cost tokens.

## Key takeaways

- Sub-word tokenizers (BPE family) balance vocabulary size against sequence length.
- Tokens drive cost, latency and context limits; count them with the provider's own API.
- Tokenization explains several "dumb" LLM failures: spelling, counting, arithmetic.

# Embeddings and Positional Information

## Token embeddings

After tokenization, each token ID indexes a row of an **embedding matrix** `E ∈ ℝ^(V × d)` (vocabulary size × model
width, e.g. 100k × 8k). The row is a learned vector. Similar tokens end up with similar vectors because similar
vectors make the next-token predictions easier.

These input embeddings are *contextless*: the vector for "bank" is the same in "river bank" and "bank account". The
transformer layers turn them into **contextual** representations, and that's what attention is for.

> **Two different "embeddings".** Inside an LLM, embeddings are internal activations. An **embedding model** (used in
> RAG) is a separate model trained to output one vector per text such that cosine similarity reflects meaning.
> Book 06 covers the second kind.

## Why position must be added

Attention compares every token with every other token, but it has no built-in notion of order. "Dog bites man" and
"man bites dog" would look identical. Transformers inject position information:

| Method | Idea | Used by |
|---|---|---|
| Sinusoidal | Add fixed sin/cos waves of different frequencies | Original Transformer |
| Learned absolute | A learned vector per position | GPT-2, BERT |
| **RoPE** (rotary) | Rotate query/key vectors by an angle proportional to position, so dot products depend on *relative* distance | Most modern LLMs |
| ALiBi | Bias attention scores by distance | Some long-context models |

Relative schemes such as RoPE extend better to long contexts. Long-context techniques (RoPE scaling, sparse or
sliding-window attention) are part of how models reached 1M-token windows.

# Attention and the Transformer Architecture

## Self-attention, step by step

For each token we compute three vectors from its current representation `x` using learned matrices:

- **Query** `q = x W_Q`: what am I looking for?
- **Key** `k = x W_K`: what do I contain?
- **Value** `v = x W_V`: what do I pass on if selected?

For a sequence packed as matrices `Q, K, V`:

```
Attention(Q, K, V) = softmax( Q Kᵀ / √d_k  +  mask ) · V
```

1. `Q Kᵀ` holds dot-product similarity between every query and every key: an `n × n` score matrix.
2. Divide by `√d_k` to keep scores in a range where softmax doesn't saturate.
3. **Causal mask**: set scores for future positions to −∞ so they get zero weight.
4. Softmax row-wise turns the scores into attention weights that sum to 1.
5. The weighted sum of value vectors is the token's new, context-aware representation.

```ts
// Single-head causal self-attention for intuition (plain arrays; real models use GPU tensors)
function selfAttention(X: number[][], Wq: number[][], Wk: number[][], Wv: number[][]): number[][] {
  const Q = matmul(X, Wq), K = matmul(X, Wk), V = matmul(X, Wv);
  const dk = Wk[0]!.length;
  return Q.map((q, i) => {
    const scores = K.map((k, j) => (j <= i ? dot(q, k) / Math.sqrt(dk) : -Infinity)); // causal mask
    const weights = softmax(scores);
    return V[0]!.map((_, c) => weights.reduce((s, w, j) => s + w * V[j]![c]!, 0));
  });
}
```

### Multi-head attention

Instead of one attention, run `h` heads in parallel, each with its own smaller `W_Q, W_K, W_V`. Different heads learn
different relations, for example syntax, coreference ("it" → "the server") or code structure. Their outputs are
concatenated and projected back to the model width.

## The transformer block

```mermaid
flowchart TB
  IN[Token embeddings + positions] --> LN1[LayerNorm]
  LN1 --> MHA[Masked multi-head self-attention]
  MHA --> ADD1((+))
  IN --> ADD1
  ADD1 --> LN2[LayerNorm]
  LN2 --> FFN[Feed-forward MLP<br/>expand ×4, GELU/SwiGLU, project back]
  FFN --> ADD2((+))
  ADD1 --> ADD2
  ADD2 --> OUT[To next block … ×N]
  OUT --> HEAD[Final norm → linear to vocabulary logits → softmax]
```

- **Residual connections** (`x + f(x)`) let gradients flow through dozens of layers (Book 01, chapter 6).
- **LayerNorm** stabilises activations.
- The **feed-forward network** is applied to each position independently and holds much of the model's
  "knowledge" in its weights.
- Stack N blocks (dozens to over a hundred in large models).

Some large models use **mixture-of-experts (MoE)** feed-forward layers. A router sends each token to a few of many
expert MLPs, so total parameters grow without a proportional increase in compute per token.

## Why attention is expensive

The score matrix is `n × n`, so compute and memory grow **quadratically** with sequence length. This is the root of:

- context-window limits and long-context pricing tiers,
- the latency of very long prompts (*prefill*),
- engineering work such as FlashAttention, KV caching and sparse attention.

Practical takeaway: a 500k-token prompt is possible on 1M-context models, but you pay for every token on every call.
Retrieval (Book 05) and prompt caching (Book 03) usually beat stuffing everything into the context.

## Key takeaways

- Attention = softmax(QKᵀ/√d)·V with a causal mask; multi-head runs several in parallel.
- A transformer block = attention + MLP, each wrapped with residual + normalisation.
- Cost grows quadratically with context length, which shapes pricing, latency and architecture choices.
