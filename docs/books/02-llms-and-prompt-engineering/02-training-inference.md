# Training Large Language Models

## Stage 1 — Pre-training

- **Data:** trillions of tokens of web text, books, code, papers and more, heavily filtered, de-duplicated and mixed.
- **Objective:** next-token cross-entropy (Book 01, chapter 4).
- **Compute:** thousands of accelerators for weeks or months; AdamW; learning-rate warm-up and decay; mixed precision.
- **Parallelism:** data, tensor, pipeline and expert parallelism to spread the model across devices.

The result is a **base model**: an extraordinary text continuer that knows a great deal, but does not reliably
follow instructions, refuse harmful requests or keep a consistent persona.

## Stage 2 — Supervised fine-tuning (SFT)

Train further on curated demonstrations: prompts paired with high-quality responses written or reviewed by people
(and increasingly by models). The model learns the *format* and *behaviour* of a helpful assistant, including
multi-turn dialogue, tool-call syntax and refusing clearly harmful requests.

## Stage 3 — Preference optimisation

**RLHF (reinforcement learning from human feedback):**

1. Collect comparisons: humans choose the better of two responses.
2. Train a **reward model** to predict those preferences.
3. Optimise the LLM with RL (e.g. PPO) to maximise reward while staying close to the SFT model (a KL penalty), so it
   doesn't "game" the reward model.

**Alternatives and extensions:**

- **DPO** (Direct Preference Optimization) optimises directly on preference pairs without a separate RL loop.
- **RLAIF / Constitutional AI** (Anthropic): the model critiques and revises its own outputs against a written set of
  principles (a "constitution"), and AI-generated preference labels supplement human ones. This scales oversight and
  makes the target values explicit.
- **RL with verifiable rewards:** reward correct answers on checkable tasks (math, code that passes tests). This is
  central to modern *reasoning* models.

```mermaid
flowchart LR
  PT[Pre-training<br/>next-token on trillions of tokens] --> BASE[Base model]
  BASE --> SFT[Supervised fine-tuning<br/>demonstrations]
  SFT --> PREF[Preference optimisation<br/>RLHF / DPO / Constitutional AI]
  PREF --> RL[RL on verifiable tasks<br/>math, code, tool use]
  RL --> ASSIST[Assistant model<br/>e.g. Claude]
```

## Fine-tuning vs prompting vs RAG (for application builders)

| Need | First choice | Why |
|---|---|---|
| Teach a format, tone or task pattern | **Prompting** (+ few-shot) | Instant, cheap, reversible |
| Use private or fresh knowledge | **RAG** (Book 05) | Updatable, citable, permission-aware |
| Consistent style/behaviour at high volume, or a small model doing a narrow task | **Fine-tuning** | Shorter prompts, lower latency/cost |
| New capability the base model lacks | Usually not achievable by fine-tuning alone | — |

Exhaust prompting and retrieval before fine-tuning. Fine-tuning is the hardest to evaluate, version and roll back.

# Inference, Decoding and Reasoning

## The generation loop

Inference has two phases:

1. **Prefill:** process the whole prompt in parallel and build the **KV cache** (keys and values for every layer and
   position). This dominates *time to first token* for long prompts.
2. **Decode:** generate one token at a time. Each step attends to the cached keys and values instead of recomputing
   the prompt. This dominates total time for long outputs.

This is why APIs price input and output differently, why streaming improves perceived latency, and why
**prompt caching** (reusing the processed prefix across requests) cuts cost and latency dramatically (Book 03).

## Decoding strategies

| Strategy | How | Effect |
|---|---|---|
| Greedy | Always take the argmax token | Deterministic, can be repetitive |
| Temperature `T` | Divide logits by `T` before softmax | `T < 1` sharper, `T > 1` more random |
| Top-k | Sample from the k most likely tokens | Cuts the long tail |
| Top-p (nucleus) | Sample from the smallest set whose probability ≥ p | Adaptive tail cut |
| Stop sequences | End when a string appears | Structural control |

> **Current Claude models reject `temperature`, `top_p` and `top_k`** (verified 2026-12-06; see
> `docs/references/claude-verified-facts.md`). Steer them with clear instructions, examples, structured outputs and the
> **effort** setting instead. Many tutorials still set `temperature: 0`. Don't copy that into Claude code.

## Context windows

The context window is the maximum number of tokens (prompt plus output) a model can attend to. Current Claude models
offer up to 1M tokens. Bigger is not free:

- every input token is billed on every call (unless cached),
- latency grows with prompt size,
- relevant facts buried in a long, noisy context can be used less reliably than the same facts in a short, focused one.

**Context engineering** (chapter 9) is the discipline of putting the *right* tokens into the window.

## Reasoning and "thinking"

Modern models can produce an internal chain of reasoning before answering. Accuracy on math, coding and multi-step
problems improves substantially. On the Claude API this is **adaptive thinking**: the model decides how much to
think. You control the depth/cost trade-off with **effort** (`low` … `max`). On the newest Claude models thinking
is always on and you tune it only via effort (Book 03).

Engineering implications:

- Higher effort means better answers on hard problems, more tokens and more latency. Measure per route.
- You no longer need to write "think step by step" for reasoning models. Do give the model the information and
  success criteria it needs.
- Reasoning is not retrieval: thinking harder does not supply facts the model doesn't have.

## Why LLMs hallucinate

- The objective rewards *plausible* continuations, not *verified* ones.
- Knowledge in the weights is compressed and lossy, and has a training cutoff.
- The model always produces some answer unless trained or instructed to abstain.

Mitigations (developed throughout the series): grounding with retrieval and citations, letting the model say "I don't
know", tool use for facts and arithmetic, structured outputs, verification steps and evals.

## Key takeaways

- Prefill builds the KV cache; decode emits tokens one by one, which explains pricing, streaming and caching.
- Sampling parameters reshape the softmax, but current Claude models are steered by instructions and effort instead.
- Reasoning improves hard tasks at a token cost; grounding, not reasoning, fixes missing knowledge.
