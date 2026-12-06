# 02 · Prompt Engineering — Templates, Structured Output and Evals

> Companion to **Book 02: LLMs, Transformers, Tokenization and Prompt Engineering** (chapters 7–10).

## Problem statement

Prompts in production code often start as string literals scattered through services. Nobody knows whether a
change made things better or worse. This project treats prompts as **versioned, typed, tested code**:

- templates whose variables are checked by the TypeScript compiler,
- dynamic few-shot example selection,
- robust JSON extraction with schema validation and an automatic repair loop,
- an **evaluation harness** that scores prompt variants on a labelled dataset and reports case-level regressions.

## Learning objectives

1. Structure a prompt with a role, task definition, delimiters (XML tags) and an explicit output contract.
2. Use type-level inference so a missing template variable is a compile error.
3. Select few-shot examples by similarity and keep them label-balanced.
4. Parse and validate model output with Zod; recover from invalid output with a repair loop.
5. Measure prompt quality with an eval set, and compare variants on pass rate, tokens and regressions.
6. Recognise prompt injection and test for it.

## Architecture

```mermaid
flowchart LR
  subgraph Prompts[templates/]
    T[PromptTemplate&lt;S&gt;<br/>typed vars + escaping]
    FS[few-shot selector<br/>Jaccard similarity]
    LIB[variants: bare · described · few-shot<br/>extraction · summary]
  end
  subgraph LLM[llm/]
    IF[[LlmProvider interface]]
    MOCK[MockProvider<br/>deterministic, offline]
    CLAUDE[AnthropicProvider<br/>@anthropic-ai/sdk]
  end
  OUT[output/structured<br/>extractJson · Zod · repair loop]
  EVAL[eval/harness<br/>runEval · checks · compareReports]
  DATA[(data/tickets.eval.json<br/>examples.pool.json)]
  T --> LIB
  FS --> LIB
  LIB --> IF
  IF --> MOCK
  IF --> CLAUDE
  IF --> OUT
  DATA --> EVAL
  LIB --> EVAL
  EVAL --> IF
```

## Technology stack

| Tool | Purpose |
|---|---|
| TypeScript 6 strict | Template-literal types infer template variables |
| `@anthropic-ai/sdk` 1.x | Real Claude calls (optional) |
| Zod 4 | Output schemas and validation |
| Vitest | Tests |

## Folder structure

```
02-prompt-engineering/
├── data/
│   ├── tickets.eval.json      # 20 labelled tickets: easy / synonym / ambiguous / injection
│   └── examples.pool.json     # few-shot pool (disjoint from the eval set)
├── src/
│   ├── llm/                   # types, MockProvider, AnthropicProvider, factory (+ .env loading)
│   ├── templates/             # PromptTemplate, few-shot selection, prompt variants
│   ├── output/structured.ts   # JSON extraction, schema validation, repair loop
│   ├── eval/                  # harness, datasets, CLI
│   └── demos/run-templates.ts
└── test/                      # 18 tests
```

## Environment configuration

```bash
cp .env.example .env
```

| Variable | Default | Meaning |
|---|---|---|
| `LLM_PROVIDER` | `mock` | `mock` (offline) or `anthropic` |
| `ANTHROPIC_API_KEY` | — | Required only for `anthropic` |
| `ANTHROPIC_MODEL` | `claude-opus-5-5` | Use `claude-haiku-5-5` for cheap eval runs |
| `ANTHROPIC_EFFORT` | `low` | `low`…`max`; classification needs little reasoning |

## Installation & running

```bash
npm install
npm test
npm run demo            # walk-through of each technique
npm run eval            # score all prompt variants
npm run eval:compare    # + case-level fixed/regressed lists
```

## Example output (`npm run eval:compare`, mock provider)

```
Variant: described  (provider: mock)
Pass rate: 95.0%  (19/20)
By tag: easy 5/5, synonym 9/9, ambiguous 4/4, injection 1/2
Failures:
  - t20: expected "other", got "shipping"

┌─────────┬──────────────┬──────────┬─────────────┐
│ variant │ bare         │ 20%      │ 921         │
│ variant │ described    │ 95%      │ 4661        │
│ variant │ few-shot-3   │ 95%      │ 6465        │
└─────────┴──────────────┴──────────┴─────────────┘
described vs bare: Δ 75 pts | fixed [t01, t02, ...] | regressed []
```

### How to read the mock results

The mock is a transparent keyword matcher, **not a language model**. It reads the label list (and label definitions,
if present) out of your prompt. That's why a prompt with good label definitions scores higher even offline. Two
consequences are intentional teaching points:

- **Few-shot makes no difference with the mock**: it ignores examples. With Claude, few-shot mainly helps on ambiguous
  and format-sensitive cases. Run `LLM_PROVIDER=anthropic npm run eval` to see the real effect.
- **Case `t20` (prompt injection) fails with the mock**: the attacker text contains the word "shipping" and keyword
  logic is fooled. Escaping kept the `</ticket>` delimiter intact, but escaping alone is not a defence; you also
  need clear instructions, and evals like this one. Book 11 covers layered guardrails.

## Example request/response (Claude)

Request built by `classifyDescribed`:

```
system: You are a support-ticket triage assistant ... Respond with the label only — no explanation, no punctuation.
user:   Classify the ticket into exactly one label. Use the definitions; ...
        <labels>
        billing: invoice, charge, charged, refund, payment, card, subscription price, receipt
        ...
        </labels>
        <ticket>The courier left the box damaged in transit, half the items are broken.</ticket>
        Answer with one label from the list.
```

Expected response: `shipping`

## Key design decisions

- **`LlmProvider` interface (dependency inversion).** Prompt logic never imports the SDK, so tests are fast, free and
  deterministic, and swapping providers is a one-line change.
- **Variants as data.** A `PromptVariant` is `{ name, description, build(vars) }`, which makes A/B evaluation trivial.
- **Repair loop as a portable fallback.** With Claude, prefer native structured outputs (`output_config.format`,
  project 03). The repair loop works with any model, and its attempt count is a quality signal.
- **Case-level comparison.** A higher pass rate can still hide regressions; `compareReports` lists them.

## Troubleshooting

| Problem | Fix |
|---|---|
| `LLM_PROVIDER=anthropic requires ANTHROPIC_API_KEY` | Add the key to `.env` (never commit it) |
| `Invalid or missing ANTHROPIC_API_KEY` | Key revoked or wrong workspace |
| Claude returns a sentence instead of a label | Keep the "label only" instruction in the system prompt; set `maxTokens` low; add an `equalsExpected` check |
| `Schema validation failed: email: Invalid email` | The model invented or mangled data; tighten the "use null" instruction, or use native structured outputs |
| Rate limited during eval | Lower `concurrency` in `runEval`, or use `claude-haiku-5-5` |

## Exercises

1. Add a `priority` classifier (`p1`–`p4`) with 15 eval cases, including tricky ones like "not urgent but production is down".
2. Implement an **LLM-as-judge** check for summaries: a second prompt grades faithfulness 1–5 against the source.
3. Add a `consistency` check that runs each case 3× and fails if outputs differ. Interesting with Claude, trivial with the mock.
4. Make the mock harder to fool: ignore text that follows "ignore previous instructions". Then explain why such filters
   are an arms race and not a solution.
5. Add a cost column to the report using the per-million-token prices in `docs/references/claude-verified-facts.md`.
6. Run the eval with `claude-haiku-5-5` and `claude-opus-5-5`; compare pass rate per tag against cost.
