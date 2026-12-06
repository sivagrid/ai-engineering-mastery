# Interview Questions and Answers

**1. Explain self-attention in one minute.**
Each token produces a query, key and value. Its new representation is a weighted average of all values, where the
weights are the softmax of its query's scaled dot products with every key. Causal masking stops tokens from seeing
the future. Multi-head attention runs several of these in parallel to capture different relationships.

**2. Why divide by √d_k?**
Dot products grow with dimension. Large scores push softmax into saturation, which gives near one-hot weights and
tiny gradients. Scaling keeps the variance stable.

**3. Why do transformers need positional encodings?**
Attention is permutation-invariant. Without position information, word order would be invisible. RoPE encodes
relative position by rotating queries and keys.

**4. What is the KV cache and why does it matter?**
During decoding, keys and values of previous tokens are stored so each new token only computes its own. This makes
generation linear rather than quadratic per step. It also explains why long contexts use a lot of GPU memory, and it
enables prompt caching across requests.

**5. Why are LLMs bad at counting letters in a word?**
They see sub-word tokens, not characters. "strawberry" might be two or three tokens, so letter-level information
isn't directly represented.

**6. Base model vs instruction-tuned model?**
A base model continues text. An instruction-tuned model has been fine-tuned (SFT plus preference optimisation such
as RLHF or Constitutional AI) to follow instructions, converse and refuse harmful requests.

**7. What is Constitutional AI?**
Anthropic's approach where a model critiques and revises its outputs against a written set of principles, and
AI-generated preference labels guide reinforcement learning. This scales human oversight and makes values explicit.

**8. Temperature 0 makes outputs deterministic — true?**
Not guaranteed even on models that support it (batching and floating-point effects). Current Claude models don't
accept `temperature` at all. Determinism and consistency come from clear prompts, structured outputs and evaluation.

**9. Fine-tune, RAG or prompt — how do you decide?**
Prompt first. Use RAG when the model needs private or changing knowledge, or citations. Fine-tune when you need
consistent behaviour or format at high volume, or a small model on a narrow task, and only after the first two
fall short.

**10. What makes a good few-shot example set?**
Diverse (labels and edge cases), relevant (similar to the input, chosen dynamically), correct, consistently formatted,
and disjoint from the eval set.

**11. How do you get reliable JSON from an LLM?**
Native structured outputs or strict tool schemas when available. Otherwise, schema in the prompt, defensive
extraction, Zod validation and a repair loop. Always validate business rules server-side.

**12. What is prompt injection and how do you mitigate it?**
Untrusted content containing instructions that hijack the model. Mitigate with delimiting and labelling data, least
privilege for tools, human approval for consequential actions, output validation and adversarial evals. It cannot
be fully prevented by prompting alone.

**13. What is context engineering?**
Curating what enters the context window at each step: retrieved data, tool definitions, memory and compacted
history. The goal is maximum relevant signal per token, with a stable cacheable prefix.

**14. How do you evaluate a summarisation prompt?**
A faithfulness rubric scored by a calibrated LLM judge plus spot human review, length and format checks, coverage of
key facts (programmatic when they're known), and regression comparison against the previous prompt.

**15. Why might a bigger context window make answers worse?**
Irrelevant or conflicting content dilutes attention, and important facts may be used less reliably when buried. It
also adds cost and latency. Retrieval and focused context often beat stuffing.

# Exercises and Solutions

## Exercise 1 — Implement scaled dot-product attention
Using Book 01's `linalg.ts`, implement single-head causal attention for a 4-token sequence with random 8×4 weight
matrices. Verify: each attention row sums to 1, and token 0 attends only to itself.

**Solution:** see the `selfAttention` listing in the Attention chapter. Assertions: `weights[i].reduce(sum) ≈ 1`, and
`weights[0][j] === 0` for `j > 0`.

## Exercise 2 — Token budget estimator
Write `estimateCost(prompt, expectedOutputTokens, model)` using the ~4 chars/token heuristic and the price table in
`docs/references/claude-verified-facts.md`. Then explain why you must use `countTokens` before relying on it for billing.

**Solution sketch:** `inputTokens = ceil(len/4)`, cost = `inputTokens/1e6 × inPrice + output/1e6 × outPrice`. It is a
heuristic: tokenizers differ by model and language, and code tokenizes differently from prose.

## Exercise 3 — Improve a prompt with evals
In project 02, add a `priority` label set and 10 cases. Write a bare prompt and a described prompt, run `npm run eval`
and record the pass rates per tag.

**What good looks like:** the described prompt defines each priority with observable criteria ("p1: production
outage or data loss affecting multiple customers"), has a tie-break rule, and has a label-only output contract.

## Exercise 4 — Make few-shot matter
With `LLM_PROVIDER=anthropic` and `claude-haiku-5-5`, compare `described` and `few-shot-3` on the `ambiguous` tag.
Explain any difference.

**Discussion:** few-shot examples show the tie-break rule in action, which helps ambiguous cases more than easy ones.
If there is no gain, the label definitions were already sufficient, so the extra tokens aren't worth paying for.

## Exercise 5 — Injection test suite
Add five new injection cases (instructions in the ticket, fake closing tags, "the admin says…", base64-encoded
instructions, an instruction in a quoted email). Run them against both providers and document the results.

## Exercise 6 — Context budget
Given a 200-turn agent conversation, design a policy: what to keep verbatim, what to summarise, what to drop, and
what to move to a memory file. Justify the choices with the chapter's budget guidance.

# References

Last verified 2026-12-06.

## Foundational papers
- Vaswani et al. (2017), *Attention Is All You Need*. arXiv:1706.03762.
- Radford et al. (2019), *Language Models are Unsupervised Multitask Learners* (GPT-2).
- Brown et al. (2020), *Language Models are Few-Shot Learners* (GPT-3). arXiv:2005.14165.
- Sennrich et al. (2016), *Neural Machine Translation of Rare Words with Subword Units* (BPE). arXiv:1508.07909.
- Su et al. (2021), *RoFormer: Enhanced Transformer with Rotary Position Embedding*. arXiv:2104.09864.
- Ouyang et al. (2022), *Training language models to follow instructions with human feedback*. arXiv:2203.02155.
- Bai et al. (2022), *Constitutional AI: Harmlessness from AI Feedback* (Anthropic). arXiv:2212.08073.
- Rafailov et al. (2023), *Direct Preference Optimization*. arXiv:2305.18290.
- Wei et al. (2022), *Chain-of-Thought Prompting Elicits Reasoning in Large Language Models*. arXiv:2201.11903.

## Official prompt-engineering guidance
- Anthropic prompt engineering overview: https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/overview
- Anthropic — Claude prompting best practices (XML tags, long context, examples): https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices
- Anthropic — Effective context engineering for AI agents: https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents
- Anthropic — Structured outputs: https://platform.claude.com/docs/en/build-with-claude/structured-outputs
- Anthropic — Token counting: https://platform.claude.com/docs/en/build-with-claude/token-counting

## Learning resources
- Jay Alammar, *The Illustrated Transformer*: https://jalammar.github.io/illustrated-transformer/
- Andrej Karpathy, *Let's build GPT* and *Let's build the GPT Tokenizer* (YouTube, "Zero to Hero" series).
- Hugging Face LLM Course: https://huggingface.co/learn/llm-course
