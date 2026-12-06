# Architecture of Production LLM Applications

Prototypes call the model directly from a route handler. Production systems put a deliberate architecture around
every model call, because LLM calls are **slow, expensive, non-deterministic, rate-limited, and a channel for
sensitive data and attacks**.

```mermaid
flowchart LR
  subgraph App[Application services]
    S1[Feature service A]
    S2[Feature service B]
    W[Batch workers]
  end
  subgraph Platform[Shared AI platform]
    GW[LLM gateway<br/>auth · limits · quotas · cache · retries · fallbacks · guardrails · metering]
    PR[Prompt & model config<br/>versioned]
    EV[Eval suite<br/>CI gate]
    OBS[Telemetry<br/>traces · metrics · logs · cost]
  end
  S1 & S2 & W --> GW --> P[(Claude API / cloud platforms)]
  PR --> S1 & S2
  GW --> OBS
  EV -.-> PR
```

## Principles

1. **One egress path.** All model traffic goes through a gateway (project 16): keys live in one place, and limits,
   caching, redaction and metering apply uniformly.
2. **Prompts and model IDs are configuration,** versioned in git and promoted through environments after evals.
3. **Every call is observable:** request id, tenant, model, tokens, cost, latency, outcome.
4. **Fail gracefully:** a degraded answer (cached, smaller model, search results only) beats an error page.
5. **Assume adversarial input:** user text, retrieved documents and tool output can all carry injected instructions.
6. **Measure quality continuously:** offline evals in CI plus online signals in production.

## The gateway pipeline (project 16)

```
validate → rate limit (token bucket) → daily quota → input guardrails (PII, injection, size)
→ single-flight coalescing → cache → route 1 [circuit breaker → timeout → retry w/ jitter]
→ fallback routes → output guardrails (PII, schema) → metering (tokens, $) → metrics, logs, server-timing
```

Each stage is a small, testable unit. The pipeline order matters: redact **before** caching and logging, check
quotas **before** spending tokens, and validate output **before** caching it.

# Reliability

## Failure modes to design for

| Failure | Typical signal | Mitigation |
|---|---|---|
| Provider overload / outage | 429, 529, 5xx, timeouts | Retries with backoff + jitter, circuit breaker, fallback model/provider |
| Your own rate limit reached | 429 with `retry-after` | Token-aware client limiting, queueing, priority classes, Batches API for bulk |
| Slow responses | p95/p99 latency spikes | Timeouts per route, streaming, lower effort / smaller model for latency-critical paths |
| Truncated output | `stop_reason: max_tokens` | Raise `max_tokens`, stream, shorten the requested output; treat as failure for structured output |
| Refusal | `stop_reason: refusal` | Don't retry blindly; handle explicitly (message, fallback policy where appropriate) |
| Invalid structured output | Parse/validation errors | Native structured outputs / strict tools; validation + repair loop |
| Bad deploys of prompts/models | Quality regression | Evals in CI, canary releases, instant rollback via config |

## Retries done right

```ts
export async function withRetry<T>(fn: (attempt: number) => Promise<T>, opts: RetryOptions): Promise<T> {
  for (let attempt = 1; attempt <= opts.attempts; attempt++) {
    try { return await fn(attempt); }
    catch (e) {
      const retryable = e instanceof ProviderError ? e.retryable : true;
      if (!retryable || attempt === opts.attempts) throw e;
      const cap = Math.min(opts.maxDelayMs, opts.baseDelayMs * 2 ** (attempt - 1));
      await sleep(Math.floor(Math.random() * cap));   // exponential backoff with FULL jitter
    }
  }
  throw new Error("unreachable");
}
```

- Retry only **retryable** errors (429, 408/409, 5xx/529, network). Never retry 400/401/403/404 unchanged.
- Use **jitter** so many clients don't retry in lockstep (thundering herd).
- **Own retries in one layer.** The Anthropic SDK retries twice by default. In a gateway that implements its own
  policy, set `maxRetries: 0` on the SDK client to avoid SDK × gateway × caller multiplication.
- Bound total time: `timeout × attempts` must fit the user-facing SLA.

## Circuit breakers and fallbacks

A breaker per route trips after N consecutive failures, fails fast during a cool-down, then lets a trial request
through (half-open). Fallback chains move traffic to the next route: a smaller model on the same provider, the same
model on another platform (e.g. a cloud provider), or a non-LLM degradation. Fallback outputs may differ in
quality, so mark responses with the model that served them and watch quality metrics per route.

## Idempotency and durability

- Side-effecting operations triggered by LLM output (tickets, emails, payments) need **idempotency keys**, so a retry doesn't act twice.
- Long workflows need **checkpoints** (LangGraph, Book 07) so a crash resumes instead of restarting and re-spending tokens.

## Graceful degradation ladder (example: support assistant)

1. Full RAG answer from the primary model.
2. Same with the fallback model.
3. Cached answer for a near-identical question (FAQ routes only).
4. "Here are the most relevant help articles" (retrieval only, no generation).
5. A clear error with a support contact.

# Cost Engineering

## Know your cost drivers

```
cost/request = input_tokens × p_in + cache_write × 1.25 p_in + cache_read × 0.1 p_in + output_tokens × p_out
```

Input tokens usually dominate RAG and agent workloads (system prompt + tools + context + history). Output tokens
dominate generation-heavy workloads (reports, code). Measure per route before optimising.

## Levers, in order of typical return

| Lever | Typical effect | Risk |
|---|---|---|
| **Prompt caching** of stable prefixes (system prompt, tools, shared documents) | Large savings on repeated prefixes; lower latency | Silent invalidators (timestamps) kill hit rates |
| **Trim input:** better retrieval/reranking, fewer chunks, compact history, smaller tool outputs | Proportional to tokens removed | Quality, if context becomes insufficient |
| **Exact-match cache + request coalescing** | Removes duplicate calls entirely | Staleness; must be tenant-scoped |
| **Batches API** for offline work | About 50% cheaper | Latency (asynchronous) |
| **Lower effort** where depth isn't needed | Fewer thinking/output tokens | Quality on hard cases; measure |
| **Smaller model** for routing, classification, extraction | Large per-call savings | Quality; keep evals per route |
| **Output limits** (`max_tokens`, concise instructions) | Fewer output tokens | Truncation if too tight |
| **Semantic cache** (FAQ-like traffic only) | High hit rates possible | Wrong answers for subtly different questions |

**Measure cost per successful task.** A cheaper model that needs retries or extra turns may cost more per outcome.

## Budgets and governance

- Per-tenant and per-feature **quotas** (project 16 enforces daily token quotas).
- **Budgets with alerts** (80% and 100% of monthly spend) per team.
- **Cost attribution** via request metadata (tenant, feature, user).
- Agents: step and token budgets per run (Book 09).
