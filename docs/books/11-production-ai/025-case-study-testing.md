# Case Study: Taking the RAG Assistant to Production

Project 08's RAG service works on a laptop. This chapter walks through what changes to run it for 2,000 engineers.

## 1. Requirements and SLOs

| Dimension | Target |
|---|---|
| Availability | 99.5% monthly (internal tool) |
| Latency | First token < 2 s p95; full answer < 12 s p95 |
| Quality | Answer accuracy ≥ 90% and groundedness 100% on the golden set; abstains on out-of-scope questions |
| Security | Answers only from documents the user may read; no PII sent to the model unnecessarily |
| Cost | ≤ a fixed monthly budget; alert at 80% |

## 2. Capacity planning

Peak: 40 questions/minute. Each answer is about 4,000 input tokens (system 800 + chunks 2,800 + question 400) and
350 output tokens.

```
Tokens/minute at peak: 40 × 4,350 ≈ 174,000 → check the provider rate limits for the account tier, with 2× headroom
Daily volume (avg 8 q/min over 10 h): 4,800 questions → 19.2M input + 1.7M output tokens/day
```

Prompt caching of the 800-token system prompt saves about 20% of input cost. Reranking to 2,000 tokens of chunks saves
another ~20%. Both go in before launch.

## 3. Architecture changes

```mermaid
flowchart LR
  UI[Web UI / Slack] --> AUTH[SSO + API gateway]
  AUTH --> RAG[RAG service x3 replicas]
  RAG --> PG[(Postgres + pgvector<br/>chunks · ACLs · feedback)]
  RAG --> LLMGW[LLM gateway<br/>project 16]
  LLMGW --> CLAUDE[(Claude API)]
  ING[Ingestion workers] --> PG
  RAG & LLMGW --> OTEL[OpenTelemetry → traces/metrics]
```

| Change | Reason |
|---|---|
| In-memory index → Postgres + pgvector with ACL column | Persistence, replicas, permission filtering in the query |
| Direct SDK calls → LLM gateway | Retries, fallbacks, quotas, redaction, metering |
| Single process → 3 stateless replicas | Availability; shared state lives in Postgres/Redis |
| Mock generator → Claude (Sonnet for answers, Haiku for query rewriting) | Quality at acceptable cost; measured on the golden set |
| Logs → traces with retrieval and generation spans | Debugging "why this answer?" |

## 4. Quality gate

The golden set grows from 20 to 150 questions sourced from real Slack questions, including 25 unanswerable and 10
injection attempts. CI runs it on every change to prompts, chunking or models, and fails on any newly failing case.

## 5. Rollout

1. **Dogfood** with the platform team for one week; collect thumbs-down reasons.
2. **Canary** to 10% of engineers with a feature flag; compare thumbs-up rate, escalation rate, latency and cost against the control.
3. **General availability** with a public "known limitations" note (freshness lag, unsupported document types).

## 6. A first incident (blameless postmortem excerpt)

*Impact:* for 50 minutes, 30% of answers cited outdated deployment-window rules. *Cause:* an ingestion connector
failed silently after a token expired, so new handbook versions weren't indexed; retrieval kept serving stale
chunks. *Detection:* user feedback, not monitoring. *Actions:* alert on "documents indexed per day" dropping to zero;
show `updatedAt` with each citation; add a freshness check to the golden set; rotate connector tokens with expiry alerts.

The lesson: **most production RAG failures are data-pipeline failures**, so monitor the pipeline as carefully as the model.

# Testing Strategies for LLM Systems

## The test portfolio

| Test type | What it checks | Example in this series |
|---|---|---|
| **Unit tests** | Deterministic code around the model: parsers, guardrails, tool handlers, prompt rendering | Project 02 templates, project 16 guardrails |
| **Contract tests with a fake transport** | Your code sends correct requests and handles every response shape, including errors | Project 03's mock `fetch` exercising the real SDK |
| **Scenario tests with scripted models** | Control flow: agent loops, approvals, budgets, fallbacks | Project 12 `ScriptedModel`, project 16 `MockProvider` |
| **Golden / eval tests** | Output quality on representative inputs | Projects 02, 08, 15 |
| **Chaos / failure-injection tests** | Resilience under errors, timeouts, overload | Project 16's random failure provider + load test |
| **Adversarial tests** | Injection, jailbreak and data-exfiltration attempts | Project 02 `injection` tag; Book 11 exercise 4 |
| **Load tests** | Throughput, rate-limit behaviour, latency under concurrency | Project 16 `npm run load` |

## Make non-determinism testable

- Keep model calls behind interfaces (`LlmProvider`, `AgentModel`, `Specialist`) and inject fakes in tests.
- Separate **mechanics** (deterministic, unit-tested) from **judgement** (model-driven, evaluated statistically).
- For live evals, run each case several times and assert on pass rates, not single outputs.
- Snapshot **requests**, not responses: assert the prompt and tool definitions you send are what you intend.

## Failure injection checklist

- [ ] Provider returns 429 with `retry-after` → backoff honoured, eventual success.
- [ ] Provider returns 529/5xx repeatedly → breaker opens, fallback serves.
- [ ] Provider hangs → timeout fires, retry or fallback.
- [ ] Response truncated (`max_tokens`) → treated as failure for structured output.
- [ ] Refusal → handled without retry storms.
- [ ] Malformed tool input or output → validation error returned to the model, loop continues.
- [ ] Vector store unavailable → degraded mode (lexical only) or clear error.
