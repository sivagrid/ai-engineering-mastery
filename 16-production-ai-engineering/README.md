# 16 · Production AI Engineering — An LLM Gateway (NestJS)

> Companion to **Book 11: Production AI Engineering**.

## Problem statement

Every team calling LLMs directly re-implements (or forgets) the same production concerns: API keys scattered across
services, no per-team limits, retries that amplify outages, no fallback when a model is overloaded, PII sent to
providers, no cost visibility, no metrics. A **gateway** centralises them. This project builds one in NestJS with a
framework-agnostic core, tested against injected failures.

## Learning objectives

1. Design a request pipeline: admission control → guardrails → cache → resilient call → output checks → metering → telemetry.
2. Implement token-bucket rate limiting and daily token quotas per tenant.
3. Implement retries with exponential backoff + jitter (retryable errors only), timeouts, circuit breakers and fallback chains.
4. Add exact-match caching **and request coalescing** (single-flight).
5. Redact PII and secrets, flag or block prompt injection, validate structured output.
6. Meter cost per tenant and expose Prometheus metrics, `server-timing` and request ids.
7. Return RFC 9457 problem details with `Retry-After`. Containerise with a non-root Docker image.

## Architecture

```mermaid
flowchart LR
  C[Client services] -->|Bearer key| API[NestJS GatewayController<br/>auth · Zod · problem details]
  API --> GW[LlmGateway core]
  subgraph GW[LlmGateway pipeline]
    A[rate limit<br/>token bucket] --> Q[daily quota] --> G1[input guardrails<br/>PII · injection · size]
    G1 --> SF[single-flight<br/>coalescing] --> CA[cache]
    CA --> R1[route 1: breaker → timeout → retry]
    R1 -->|fail| R2[route 2: fallback model]
    R1 & R2 --> G2[output guardrails<br/>PII · JSON keys]
    G2 --> M[metering<br/>tokens · cost]
  end
  R1 --> P1[(Claude Opus 5.5 / mock)]
  R2 --> P2[(Claude Haiku 5.5 / mock)]
  GW --> OBS[/metrics · logs · server-timing/]
```

## Technology stack

NestJS 12, Zod 4, `@anthropic-ai/sdk` (SDK retries disabled; the gateway owns retry policy), Vitest, Docker.

## Folder structure

```
16-production-ai-engineering/
├── src/core/            # types, gateway pipeline, resilience, limits, cache, guardrails, observability, pricing
├── src/providers/       # MockProvider (latency/failure injection), AnthropicProvider
├── src/api/             # Nest module + controller
├── src/config.ts        # Zod-validated env → gateway + API keys
├── src/main.ts · src/load-test.ts
├── Dockerfile · docker-compose.yml · .dockerignore
└── test/                # 19 tests: core + e2e
```

## Environment configuration

| Variable | Default | Notes |
|---|---|---|
| `PROVIDERS` | `mock` | `anthropic` (adds Opus primary + Haiku fallback), or `mock` |
| `ANTHROPIC_API_KEY` | — | Required for `anthropic` |
| `PRIMARY_MODEL` / `FALLBACK_MODEL` | `claude-opus-5-5` / `claude-haiku-5-5` | |
| `RATE_LIMIT_PER_MINUTE` | `60` | Per tenant |
| `DAILY_TOKEN_QUOTA` | `200000` | Per tenant |
| `CACHE_TTL_SECONDS` | `300` | `0` disables reuse |
| `GATEWAY_KEYS` | `dev-key-acme:acme,...` | `key:tenant` pairs. **Dev only**: use a secret store in production |
| `MOCK_FAILURE_RATE` / `MOCK_LATENCY_MS` | `0` / `20` | Resilience demos |

## Installation & running

```bash
npm install
npm test
npm run load                      # 300 concurrent requests, 30% injected failures
npm start                         # http://localhost:3016
docker compose up --build         # after cp .env.example .env (requires Docker)
```

## Example request and response

```bash
curl -s -X POST http://localhost:3016/v1/complete \
  -H "authorization: Bearer dev-key-acme" -H "content-type: application/json" \
  -d '{"messages":[{"role":"user","content":"Summarise our refund policy for jane@x.io"}]}'
```

```json
{ "text": "(mock) Answer to: Summarise our refund policy for [EMAIL]", "model": "mock-1", "provider": "mock",
  "cached": false, "usage": { "inputTokens": 31, "outputTokens": 15, "costUsd": 0 },
  "guardrails": { "inputRedactions": 1, "outputRedactions": 0, "injectionSuspected": false },
  "requestId": "4c1f…", "latencyMs": 22 }
```

Error (rate limited) — `429`, `Retry-After: 1`, `content-type: application/problem+json`:

```json
{ "type": "https://errors.example.com/rate_limited", "title": "rate_limited", "status": 429, "detail": "rate limit exceeded", "requestId": "…" }
```

## Expected load-test output

```
requests=300 ok=300 failed=0 throughput=3522 req/s
cache hits=0 coalesced=… primary calls=78 fallback calls=5
gateway_retries_total{route="mock-1"} 18
gateway_fallbacks_total{to="mock-1"} 5
gateway_latency_ms{quantile="0.95"} 76
```

With 30% of primary calls failing, retries and fallbacks keep the success rate at 100%. Coalescing collapses 300
requests (60 unique questions) into about 80 upstream calls. Exact numbers vary because failures are random.

## Key design decisions

- **Framework-agnostic core:** `LlmGateway` has no NestJS dependency, so it's testable with fake clocks and providers.
- **The gateway owns retries** (SDK `maxRetries: 0`), avoiding multiplied attempts (SDK × gateway × client).
- **Retry only retryable errors;** never fall back on 400s or refusals, where another model won't fix a bad request.
- **The circuit breaker per route** fails fast during outages and protects the provider and your latency.
- **Tenant-scoped cache keys** prevent cross-tenant leakage. Caching happens after redaction, so no PII is stored.
- **Problem details + `Retry-After`** give clients machine-readable errors and backoff hints.
- **Prometheus text metrics and JSON logs without prompt content:** observability without leaking data.

## Troubleshooting

| Problem | Fix |
|---|---|
| 401 on every request | `GATEWAY_KEYS` format `key:tenant`; send `Authorization: Bearer <key>` |
| 503 `upstream_unavailable` | All routes failed or breakers open; check `/health` breaker states and provider keys |
| 429 `quota_exhausted` | Raise `DAILY_TOKEN_QUOTA` or wait for UTC midnight |
| Costs show 0 | Mock model has zero price; with Anthropic, check `PRICES` includes your model |
| Docker healthcheck failing | Ensure `.env` exists and `PORT` matches |

## Exercises

1. Replace the in-memory limiter, quota and cache with Redis so multiple gateway replicas share state.
2. Add a **semantic cache** for an FAQ route (embeddings from project 05) with a similarity threshold, and build an eval to choose the threshold.
3. Add **streaming** (`POST /v1/stream`, SSE) while keeping metering correct.
4. Export traces with OpenTelemetry (`@opentelemetry/sdk-node`) instead of the minimal tracer.
5. Add per-tenant model allow-lists and a monthly budget in dollars with alerts at 80%.
6. Add a CI eval gate: a golden set of 20 prompts that must keep passing when the model or prompt changes.
