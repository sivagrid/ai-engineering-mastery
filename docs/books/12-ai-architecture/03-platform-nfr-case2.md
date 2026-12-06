# Non-Functional Architecture for AI Systems

Functional demos are easy. Architecture is about the non-functional requirements: latency, throughput, cost,
reliability, security, privacy, evolvability. LLMs change the usual calculations in several ways.

## Latency budgets

An LLM call is typically hundreds of milliseconds to tens of seconds, dominated by output length and reasoning
effort. Work backwards from the user experience:

| Experience | Budget | Design implications |
|---|---|---|
| Autocomplete / inline suggestion | < 500 ms | Small model, low effort, short output, aggressive caching |
| Chat answer | First token < 2 s; full answer < 15 s | Streaming; retrieval < 300 ms; prompt caching |
| Agentic task (interactive) | 30 s – 5 min with progress updates | Stream intermediate steps; parallel tools; step budgets |
| Background job | Minutes to hours | Batches API; queues; retries; no streaming needed |

Write the budget per stage (retrieval 200 ms, rerank 300 ms, first token 1.5 s …) and measure each stage in traces.

## Throughput and rate limits

Provider rate limits (requests, input tokens and output tokens per minute) are a hard capacity ceiling. Architect for them:

- A central **LLM gateway** with token-aware rate limiting and queueing (project 16).
- **Priority classes**: interactive requests ahead of batch work.
- **Backpressure**: return 429/503 with `Retry-After` to your own clients rather than piling up requests.
- **Batch offline work** through the Batches API.

## Cost modelling (worked example)

A support assistant handles 20,000 conversations/day, averaging 3 turns. Each turn: 6,000 input tokens (system
prompt 2,000 + retrieved context 3,000 + history 1,000) and 400 output tokens.

```
Daily input  = 20,000 × 3 × 6,000 = 360M tokens
Daily output = 20,000 × 3 × 400   =  24M tokens
```

On a model priced at $2 / $10 per MTok (input/output): 360 × $2 + 24 × $10 = **$960/day**.

With prompt caching of the 2,000-token system prompt (cache reads at about 10% of the input price):
cached = 120M tokens at $0.20 = $24, instead of $240. That saves about $216/day (~22%) for a few lines of
configuration. Shrinking retrieved context from 3,000 to 1,500 tokens by reranking saves another ~$180/day. **Model
choice, caching and context size are architecture decisions with direct financial impact.** (Prices are
illustrative; use the current table in `docs/references/claude-verified-facts.md`.)

## Reliability

- Provider outages and overload happen: use retries with backoff, circuit breakers and a fallback (a secondary model,
  cached answers, or graceful degradation such as "search results only").
- Idempotency for agent side effects (a retried step must not post a note twice).
- Durable workflows (checkpoints) for anything longer than a request.

## Security and privacy architecture

```mermaid
flowchart LR
  U[User] -->|authN| GW[API gateway]
  GW --> APP[AI service]
  APP -->|ACL-filtered retrieval| KB[(Knowledge stores)]
  APP -->|redacted prompts| LLM[Claude API]
  APP -->|scoped creds| TOOLS[Tools / MCP]
  APP --> AUD[(Audit log)]
  subgraph Trust boundary: untrusted content
    WEB[Web pages, emails, tickets, uploaded docs]
  end
  WEB --> APP
```

Threat-model AI features like any system, plus AI-specific threats: prompt injection (direct and indirect), data
exfiltration through tools, over-privileged agents, training-data and PII exposure, model output used unsafely
(e.g. inserted into SQL or HTML). Controls: least privilege, input/output validation, approval gates, redaction,
tenant isolation in retrieval, and audit logging.

## Data architecture

| Data | Store | Notes |
|---|---|---|
| Source documents | Object storage + metadata DB | Versioned; deletion propagates to indexes |
| Chunks + embeddings | pgvector / vector DB | Model name/version per vector |
| Conversations | Relational DB | Retention policy; PII handling |
| Agent state / checkpoints | Checkpointer DB | Needed for pause/resume and audit |
| Traces & evals | Observability store | Sampled content; redacted |
| Prompt and model config | Versioned config (git) | Roll forward/back like code |

# Reference Architecture: An Internal Agent Platform

Once several teams build agents, shared platform components prevent each from re-solving the same problems.

```mermaid
flowchart TB
  subgraph Clients
    WEB[Web apps] 
    SLACK[Chat bots]
    IDE[IDE / Claude Code]
    JOBS[Batch jobs]
  end
  subgraph Platform
    GW[LLM gateway<br/>auth · quotas · caching · guardrails · metering]
    REG[Agent & prompt registry<br/>versioned configs]
    TOOLGW[Tool gateway / MCP hub<br/>authz · audit · rate limits]
    MEM[Memory & retrieval service<br/>ACL-aware]
    ORCH[Workflow runtime<br/>LangGraph + checkpointer]
    EVAL[Evaluation service<br/>datasets · graders · CI hooks]
    OBS[Observability<br/>traces · cost · quality dashboards]
  end
  Clients --> ORCH --> GW --> LLM[(Claude API / cloud platforms)]
  ORCH --> TOOLGW --> SYS[(Internal systems)]
  ORCH --> MEM
  REG --> ORCH
  ORCH --> OBS
  EVAL --> REG
```

| Component | Responsibility |
|---|---|
| **LLM gateway** | Single egress to model providers: keys, quotas per team, retries/fallbacks, prompt caching, PII redaction, cost metering |
| **Agent/prompt registry** | Versioned agent definitions (model, prompt, tools, budgets); promotion dev → staging → prod after evals |
| **Tool gateway / MCP hub** | Central authorisation and audit for tools; one place to revoke access |
| **Memory & retrieval** | Shared, permission-aware RAG and memory APIs |
| **Workflow runtime** | Durable orchestration with checkpoints and human gates |
| **Evaluation service** | Datasets, graders, regression reports; blocks promotions that regress |
| **Observability** | End-to-end traces, cost per team/feature, quality metrics, alerting |

Build incrementally: gateway first (immediate cost and security wins), then evaluation, then registry and tool gateway.

# Designing for Change

Models, prices and APIs change every few months. Architect so change is cheap and safe.

1. **Abstract the provider** behind an interface (`LlmProvider`, project 02) or a gateway, while still allowing
   provider-specific features where they matter.
2. **Version prompts and agent configs** in git, and review them like code.
3. **Pin model IDs** in configuration, never scattered in code. Upgrade deliberately.
4. **Evals gate upgrades:** run the full eval suite on the new model and effort before switching, and compare cost
   per successful task, not per token.
5. **Shadow and canary:** run the new model in shadow on live traffic (log, don't serve), then route a small
   percentage, with automatic rollback on quality or error regressions.
6. **Re-embedding plans** for embedding-model changes (Book 06).
7. **Read migration guides:** API behaviours change between model generations (e.g. sampling parameters, thinking
   configuration, prefill support on current Claude models). Book 03 lists the current rules.

# Case Study 2: A Multi-Agent Research Assistant

**Goal:** answer broad questions ("Compare three approaches to multi-tenant vector search for our scale") with a
sourced report.

```mermaid
flowchart TB
  Q[Question] --> LEAD[Lead researcher<br/>plans sub-questions]
  LEAD --> R1[Searcher 1<br/>web + docs]
  LEAD --> R2[Searcher 2]
  LEAD --> R3[Searcher 3]
  R1 & R2 & R3 --> SYN[Lead synthesises<br/>draft report]
  SYN --> CIT[Citation checker<br/>verifies claims against sources]
  CIT -->|unsupported claims| SYN
  CIT --> OUT[Final report with sources]
```

Design choices:

- **Orchestrator–workers** because sub-questions aren't known in advance and benefit from parallel, isolated contexts.
- **Workers return compressed findings** (key facts + source URLs), never raw pages, to keep the lead's context small.
- **A citation checker** is a separate agent with only read access to the collected sources. It's a debate pattern focused on faithfulness.
- **Budgets:** a maximum number of workers and searches per worker, plus a token budget for the whole run. Breadth costs tokens.
- **Evaluation:** a set of questions with known key facts; grade coverage, citation accuracy and cost.

Lessons that transfer from published experience with such systems: invest in the lead agent's delegation prompts
(clear sub-task boundaries, expected output format), scale effort to query complexity, and evaluate end results
rather than prescribing exact intermediate steps.
