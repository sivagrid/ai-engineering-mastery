# Evaluation in CI and Production

## The evaluation pyramid

```mermaid
flowchart TB
  A[Unit tests<br/>parsers · guardrails · tools · prompt rendering<br/>fast, deterministic, every commit] --> B[Offline evals<br/>golden datasets · graders<br/>on prompt/model/retrieval changes]
  B --> C[Pre-release checks<br/>adversarial · load · cost<br/>before deploy]
  C --> D[Online monitoring<br/>feedback · sampled LLM-judge · A/B<br/>continuous]
```

## Offline evals as a CI gate

1. A versioned **golden dataset** per feature (inputs + expected outputs or rubrics), including edge and adversarial cases.
2. **Graders:** exact or programmatic checks where possible; calibrated LLM judges for open-ended quality; human review for samples.
3. **Thresholds** per metric (e.g. accuracy ≥ 0.9, groundedness = 1.0, cost per item ≤ X).
4. **Regression diff:** the build fails on newly failing cases even if the average improves.
5. **Run on change:** prompts, models, effort levels, retrieval settings, chunking, tool descriptions.

Projects in this series already do this at small scale: project 02's harness (`compareReports`), project 08's RAG
thresholds in tests, project 15's pattern benchmark.

```yaml
# .github/workflows/evals.yml (sketch)
on:
  pull_request:
    paths: ["prompts/**", "src/llm/**", "config/models.json"]
jobs:
  evals:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - run: npm ci
      - run: npm run eval -- --compare --fail-on-regression
        env: { ANTHROPIC_API_KEY: "${{ secrets.ANTHROPIC_API_KEY }}", ANTHROPIC_MODEL: claude-haiku-5-5 }
```

Keep a cheap offline variant (mocks) for every commit, and run live-model evals on relevant changes or nightly.

## Online evaluation

- Explicit feedback (thumbs, "was this helpful"), with reasons.
- Implicit signals: re-asks, abandonments, escalations to humans, edits to drafts.
- Sampled LLM-judge scoring of production traffic (with privacy controls).
- **A/B tests and canaries** for prompt or model changes, watching quality, latency and cost together.
- Feed failures back into the golden dataset.

# Deployment

## Packaging

Project 16 ships a multi-stage Dockerfile that runs as a non-root user with a health check:

```dockerfile
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --ignore-scripts && npm install tsx@4 --no-save --ignore-scripts

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3016
COPY --from=deps /app/node_modules ./node_modules
COPY package.json tsconfig.json ./
COPY src ./src
USER node
HEALTHCHECK --interval=15s --timeout=3s CMD wget -qO- http://127.0.0.1:3016/health || exit 1
CMD ["node", "--import", "tsx", "src/main.ts"]
```

For larger services, compile TypeScript in a build stage and run plain JavaScript in the runtime image.

## Configuration and secrets

- 12-factor configuration validated at startup (project 16's `Env` Zod schema fails fast on bad config).
- Secrets from a secret manager; separate keys per environment and service.
- Model IDs, prompt versions, limits and feature flags in configuration, so rollbacks need no deploys.

## Scaling

- LLM services are I/O-bound: scale horizontally; keep instances stateless.
- Move shared state (rate limits, quotas, caches, checkpoints) to Redis or a database when running more than one replica.
- Respect provider rate limits globally, not per instance: a central limiter, or partitioned quotas per instance.
- Use queues for spiky or batch workloads, and the Batches API for offline processing.

## Release strategies

| Change | Strategy |
|---|---|
| Code | Normal CI/CD with tests |
| Prompt / model / effort | Offline eval gate → shadow traffic → canary (1–5%) → full rollout; instant rollback via config |
| Embedding model | New index built in parallel; dual-write; evaluate; switch reads (Book 06) |
| Agent tools/permissions | Staged rollout with approval gates kept on; audit-log review |

## Runbook essentials

- **Provider incident:** confirm via error and fallback metrics and the provider status page; verify breakers and
  fallbacks engage; communicate the degraded mode.
- **Cost spike:** identify the tenant, feature or prompt from cost dashboards; apply quota; check for loops, abuse or cache regressions.
- **Quality regression:** compare eval runs; roll back prompt/model config; add failing cases to the golden set.
- **Data leak suspicion:** disable the feature flag, preserve logs, follow the incident-response process.

# Governance

Production AI needs explicit ownership and policy, scaled to the risk of each use case.

| Area | Practices |
|---|---|
| **Use-case risk tiers** | Classify features (internal productivity vs customer-facing vs high-stakes decisions); stricter controls for higher tiers |
| **Ownership** | A named owner per prompt, agent and eval set |
| **Documentation** | Model/prompt cards: purpose, data used, known limitations, eval results |
| **Human oversight** | Required review for high-impact outputs; clear escalation paths |
| **Data governance** | Approved data sources per feature; retention; consent where required |
| **Vendor management** | Contract terms, data processing agreements, regions, retention settings |
| **Incident management** | AI-specific incident categories (harmful output, data exposure, runaway cost) |
| **Frameworks** | NIST AI Risk Management Framework; OWASP Top 10 for LLM Applications; applicable regulation for your sector and region |

Governance should enable teams: a paved road (gateway, eval templates, approved patterns) makes the safe way the easy way.

# Production Readiness Checklist

**Architecture & reliability**
- [ ] All model calls go through the gateway; SDK retries disabled where the gateway retries.
- [ ] Timeouts, retries (retryable only), breaker and fallback per route; graceful degradation path.
- [ ] Every `stop_reason` handled (including `max_tokens` and `refusal`).
- [ ] Idempotency for LLM-triggered side effects; checkpoints for long workflows.

**Cost & performance**
- [ ] Prompt caching on stable prefixes, with the hit rate monitored.
- [ ] Quotas and budgets per tenant/feature with alerts.
- [ ] Streaming for user-facing generation; latency SLOs per route.

**Security & privacy**
- [ ] PII and secret redaction before egress and logging; tenant-scoped retrieval and caches.
- [ ] Prompt-injection defences and adversarial evals; least-privilege tools; approvals for side effects.
- [ ] Output treated as untrusted before use in SQL/HTML/shell/APIs.
- [ ] Secrets in a manager; rotation; no secrets in prompts.

**Quality**
- [ ] Golden datasets and CI eval gates with regression diffs.
- [ ] Online feedback captured and fed back into datasets.
- [ ] Canary + rollback process for prompt and model changes.

**Operations**
- [ ] Traces, metrics, structured logs (no raw content unless approved), dashboards and alerts.
- [ ] Runbooks for provider incidents, cost spikes, quality regressions and data incidents.
- [ ] Owners and documentation for each AI feature.

# Interview Questions and Answers

**1. Why put an LLM gateway in front of providers?**
Central keys, limits, quotas, caching, retries/fallbacks, redaction, metering and telemetry, applied consistently to
every team, with one place to change providers or policies.

**2. How do you design retries for LLM calls?**
Retry only retryable errors with exponential backoff and jitter, honour `retry-after`, bound total time, implement
retries in one layer only, and combine with circuit breakers and fallbacks.

**3. Name three effective cost levers.**
Prompt caching of stable prefixes, trimming input (better retrieval, compact history), and routing simple tasks to
smaller models or lower effort, all validated by cost per successful task.

**4. How do you reduce perceived latency?**
Stream, cache prompt prefixes, shrink prompts, use lower effort or faster models on critical paths, and parallelise
independent steps.

**5. How do you defend against indirect prompt injection?**
Treat external content as data with delimiters, minimise the capabilities of components that read it, require
approval for side effects, validate outputs, monitor, and test with adversarial evals.

**6. What do you log for an LLM request?**
Ids, tenant, model/route/prompt version, token and cache usage, cost, latency breakdown, outcome and stop reason,
guardrail flags, and redacted, sampled content only where policy allows.

**7. How do you safely change the production model?**
Run offline evals and compare cost per successful task, shadow traffic, canary with automatic rollback on quality,
error or latency regressions, then roll out via configuration.

**8. Why can a semantic cache be dangerous?**
Two semantically similar questions can need different answers (different product, date, account). It returns
confidently wrong cached answers unless restricted to FAQ-like traffic and validated with evals.

**9. What is "denial of wallet"?**
Abuse that drives up model spend. Mitigate with authentication, rate limits, quotas, input limits, budgets and anomaly alerts.

**10. What belongs in a CI eval gate?**
Versioned golden datasets, graders with thresholds, regression diffs (no newly failing cases), adversarial cases, and
cost/latency checks, triggered by prompt, model, retrieval or tool changes.

# Exercises and Solutions

## Exercise 1 — Shared state for replicas
Move project 16's limiter, quota and cache to Redis (`INCR` with TTL for windows, or a Lua token bucket). Run two
gateway instances and show that the limit holds globally.

## Exercise 2 — Fallback quality monitor
Add a metric for responses served by fallback routes, and an eval comparing the fallback model's answers with the
primary's on your golden set. Decide which routes may fall back and which should fail.

## Exercise 3 — Prompt-caching audit
For a RAG route, log `cache_read_input_tokens` per request (live), find what invalidates the cache (timestamps? tool
order?), fix it, and report the cost delta.

## Exercise 4 — Adversarial eval set
Write 20 injection attempts (direct and indirect, encoded, multilingual). Run them through project 08 + project 16 with
blocking off and on. Report detection rate, false positives and what the model did.

## Exercise 5 — Budget alerts
Add a monthly dollar budget per tenant with webhook alerts at 80% and 100%, and a hard stop option.

## Exercise 6 — Readiness review
Apply the Production Readiness Checklist to one of your own LLM features and write the gap list with owners and dates.

# References

Last verified 2026-12-06.

| Resource | URL |
|---|---|
| OWASP Top 10 for LLM Applications | https://genai.owasp.org/llm-top-10/ |
| NIST AI Risk Management Framework | https://www.nist.gov/itl/ai-risk-management-framework |
| OpenTelemetry GenAI attributes | https://opentelemetry.io/docs/specs/semconv/registry/attributes/gen-ai/ |
| Claude — Reducing latency | https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-latency |
| Claude — Rate limits | https://platform.claude.com/docs/en/api/rate-limits |
| Claude — Errors | https://platform.claude.com/docs/en/api/errors |
| Claude — Prompt caching | https://platform.claude.com/docs/en/build-with-claude/prompt-caching |
| Claude — Batch processing | https://platform.claude.com/docs/en/build-with-claude/batch-processing |
| RFC 9457 Problem Details for HTTP APIs | https://www.rfc-editor.org/rfc/rfc9457 |
| AWS Architecture Blog — Exponential backoff and jitter | https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/ |
