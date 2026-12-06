# 15 · Multi-Agent Systems — Coordination Patterns Compared

> Companion to **Book 12: Advanced AI Architecture and Multi-Agent Systems**.

## Problem statement

"Use multiple agents" is easy to say and expensive to get wrong. Every coordination pattern trades **quality**
(precision and recall) against **cost** (model calls and tokens) and **complexity**. This project implements six
patterns without any framework (single agent, sequential pipeline, parallel fan-out, supervisor routing,
debate/critique, blackboard) and **benchmarks them on the same labelled code-review dataset**, so the trade-offs are
numbers, not opinions.

## Learning objectives

1. Implement the six core multi-agent coordination patterns behind one `Specialist` interface.
2. Aggregate findings from several agents (de-duplication, severity merge, attribution).
3. Route with a cheap supervisor/triage step to save cost.
4. Use a critic (debate) to raise precision by removing false positives.
5. Run a blackboard until quiescence, with a round limit.
6. Evaluate patterns with precision/recall/F1 *and* calls/tokens, offline or with Claude.

## Architecture

```mermaid
flowchart TB
  T[(data/review-tasks.json<br/>6 snippets · labelled issues)] --> B[benchmark.ts]
  B --> P1[single<br/>generalist]
  B --> P2[pipeline<br/>sec → perf → rel]
  B --> P3[parallel<br/>fan-out + aggregate]
  B --> P4[supervisor<br/>triage → selected]
  B --> P5[debate<br/>parallel → critic → judge]
  B --> P6[blackboard<br/>findings + fixer patches]
  P1 & P2 & P3 & P4 & P5 & P6 --> S{{Specialist interface}}
  S --> R[RuleSpecialist<br/>deterministic, offline]
  S --> C[ClaudeSpecialist<br/>LLM_PROVIDER=anthropic]
  B --> E[evaluate.ts<br/>precision · recall · F1 · calls · tokens]
```

## Technology stack

TypeScript (strict), `@anthropic-ai/sdk` (optional Claude specialists), Zod, Vitest.

## Folder structure

```
15-ai-multi-agent-systems/
├── data/review-tasks.json          # 6 code snippets with ground-truth issues (2 are clean)
├── src/types.ts                    # Finding, Specialist, CostMeter
├── src/agents/rule-specialists.ts  # security, performance, reliability, generalist; triage; critic
├── src/agents/claude-specialist.ts # same interface, backed by Claude
├── src/patterns/patterns.ts        # aggregate + 6 patterns
├── src/evaluate.ts · benchmark.ts
└── test/patterns.test.ts           # 9 tests
```

## Environment configuration

`LLM_PROVIDER=mock` (default) or `anthropic` with `ANTHROPIC_API_KEY`; `ANTHROPIC_MODEL` defaults to `claude-haiku-5-5`
for cheap specialist calls.

## Installation & running

```bash
npm install
npm test
npm run benchmark
LLM_PROVIDER=anthropic npm run benchmark     # real Claude specialists (≈100 short calls)
```

## Expected output (offline)

```
6 review tasks · provider=mock
│ pattern      │ precision │ recall │ f1     │ calls │ tokens │
│ 'single'     │ '1.00'    │ '0.45' │ '0.63' │ 6     │ 1167   │
│ 'pipeline'   │ '0.79'    │ '1.00' │ '0.88' │ 18    │ 3882   │
│ 'parallel'   │ '0.79'    │ '1.00' │ '0.88' │ 18    │ 3501   │
│ 'supervisor' │ '0.79'    │ '1.00' │ '0.88' │ 18    │ 2847   │
│ 'debate'     │ '0.85'    │ '1.00' │ '0.92' │ 24    │ 5019   │
│ 'blackboard' │ '0.79'    │ '1.00' │ '0.88' │ 38    │ 8494   │
```

How to read it:

- **Single agent** is cheapest but misses specialist issues (recall 0.45).
- **Specialists** (pipeline/parallel) reach full recall but inherit a noisy detector's false positives.
- **Supervisor** keeps quality with fewer tokens by skipping irrelevant specialists.
- **Debate** buys precision with an extra critic call per task.
- **Blackboard** iterates until quiescence. It's the most flexible and the most expensive.

The offline specialists are deterministic rule sets designed to exhibit these behaviours. Run with Claude to measure
real numbers on your own tasks; the harness is the reusable part.

## Key design decisions

- **One `Specialist` interface** for rule-based and Claude agents: patterns don't know which they're using, so you can test offline and run live.
- **`CostMeter` on every call**: cost is a first-class metric next to quality.
- **Aggregation is explicit and tested**: de-duplicate by issue, keep the highest severity, record which agents agreed.
- **Bounded iteration** (blackboard `maxRounds`, quiescence detection) to prevent runaway loops.

## Troubleshooting

| Problem | Fix |
|---|---|
| Claude specialists return nothing | Check the JSON array output; they're constrained to allowed issue ids |
| Rate limits in live mode | Patterns run specialists in parallel; reduce tasks or add a concurrency limit |
| Numbers differ from the README in live mode | Expected; LLM specialists behave differently from rules |

## Exercises

1. Add a **voting** pattern: run the generalist 3× (live) and keep findings reported at least twice.
2. Make the supervisor smarter: a Claude Haiku triage call with structured output; compare routing accuracy and tokens.
3. Add a **hierarchical** pattern: a "security lead" supervises two security sub-specialists.
4. Add 10 more labelled snippets (including tricky false-positive bait) and re-run the benchmark.
5. Re-implement the parallel + debate pattern in LangGraph (project 10 style) and compare code size and observability.
