# Reference Architectures for AI Systems

Most production AI systems are combinations of a few recurring architectures. Recognising them lets you reuse proven
designs and reason about cost, latency and risk before you write code.

## 1. LLM feature behind an API

```mermaid
flowchart LR
  C[Client] --> API[Service<br/>NestJS] --> GW[LLM gateway<br/>retries · caching · guardrails · metering] --> M[(Claude API)]
  API --> DB[(App DB)]
```

One call or a short chain per request: summarisation, classification, extraction, drafting. It's the most common and
the cheapest. Book 11's gateway (project 16) is the key component.

## 2. Retrieval-augmented assistant

```mermaid
flowchart LR
  U[User] --> APP[Assistant API] --> RET[Hybrid retrieval + rerank] --> VDB[(Vector + lexical index)]
  APP --> LLM[Claude] --> APP
  ING[Ingestion pipeline] --> VDB
```

Book 05 and capstone C1. The main risks are retrieval quality, permissions and grounding.

## 3. Tool-using agent

```mermaid
flowchart LR
  U[Task] --> A[Agent loop] <--> M[Claude]
  A <--> T1[Internal APIs]
  A <--> T2[MCP servers]
  A --> H[Human approval]
```

Book 09 and project 12. The main risks are side effects, injection, runaway cost and non-determinism.

## 4. Multi-agent system

```mermaid
flowchart TB
  O[Orchestrator / supervisor] --> S1[Specialist A]
  O --> S2[Specialist B]
  O --> S3[Specialist C]
  S1 & S2 & S3 --> ST[(Shared state / artefacts)]
  ST --> O
  O --> HITL[Human gates]
```

This book's subject: specialists with separate contexts, coordinated through an orchestrator and shared state.

## 5. Event-driven / batch AI pipeline

Queue → workers → LLM (often the Batches API at lower cost) → results store. Used for enrichment, classification of
backlogs, and eval runs. It's latency-tolerant and cost-optimised.

## Choosing

| Question | Points toward |
|---|---|
| Is one model call enough? | Architecture 1 |
| Does the answer depend on private documents? | 2 |
| Must the system take actions or explore? | 3 |
| Do sub-tasks need different expertise, context isolation or parallelism? | 4 |
| Is latency irrelevant and volume high? | 5 |

Architectures compose: C1 is architecture 2 with a gateway; C2 combines 1, 3 and MCP; C3 is architecture 4 with human gates.

## Cross-cutting concerns

Every architecture needs the same production layer (Book 11): authentication and authorisation, rate limiting,
caching, guardrails, observability, evaluation, cost control and incident response. Build it once as a shared
gateway or library rather than per feature.

# When Multiple Agents Help (and When They Don't)

Multi-agent systems are not automatically better. They pay off when at least one of these holds:

| Reason | Example |
|---|---|
| **Context isolation** | Each reviewer reads different files; the orchestrator sees only summaries |
| **Specialisation** | Security, performance and UX reviewers with focused prompts and tools |
| **Parallelism** | Ten files reviewed simultaneously; research questions explored concurrently |
| **Least privilege** | The agent with write access is not the one reading untrusted web content |
| **Independent verification** | A reviewer that didn't write the code catches different errors |

They cost more tokens (Anthropic's multi-agent research write-up reports several times the tokens of a single-agent
chat), add coordination failure modes, and are harder to debug. Project 15's benchmark makes the trade-off concrete:
specialists doubled recall over a single generalist, at about three times the calls.

**Default:** one well-designed agent with good tools. Split into multiple agents when you can name which of the five
reasons applies and you can measure the improvement.

# Multi-Agent Coordination Patterns

## The six core patterns

| Pattern | Shape | Strength | Weakness |
|---|---|---|---|
| **Single agent** | One model, all tools | Cheapest, simplest | Generalist blind spots, context bloat |
| **Sequential pipeline** | A → B → C with hand-offs | Clear stages, easy to reason about | Slow; errors propagate downstream |
| **Parallel fan-out / fan-in** | N workers → aggregator | Fast, independent perspectives | Aggregation logic; duplicate work |
| **Supervisor / router** | Triage decides who acts | Cost-efficient; dynamic | Router errors skip needed experts |
| **Debate / critique** | Proposers → critic → judge | Higher precision, fewer false positives | Extra calls; can over-prune |
| **Blackboard** | Agents read and write shared state until quiescent | Flexible, emergent collaboration | Hardest to bound and debug |

Project 15's results on a labelled code-review benchmark (offline specialists):

| Pattern | Precision | Recall | F1 | Calls |
|---|---|---|---|---|
| single | 1.00 | 0.45 | 0.63 | 6 |
| pipeline | 0.79 | 1.00 | 0.88 | 18 |
| parallel | 0.79 | 1.00 | 0.88 | 18 |
| supervisor | 0.79 | 1.00 | 0.88 | 18 (fewest tokens of the specialist patterns) |
| debate | 0.85 | 1.00 | 0.92 | 24 |
| blackboard | 0.79 | 1.00 | 0.88 | 38 |

## Pattern details

### Sequential pipeline with hand-offs

```ts
export async function pipeline(code: string, specialists: Specialist[]): Promise<PatternResult> {
  const meter = new CostMeter();
  const findings: Finding[] = [];
  for (const s of specialists) findings.push(...(await s.review(code, findings, meter)));  // each sees prior work
  return { pattern: "pipeline", findings: aggregate(findings), meter };
}
```

Use it for workflows with natural stages: plan → design → implement → test → review (capstone C3).

### Parallel fan-out / fan-in

```ts
const results = await Promise.all(specialists.map((s) => s.review(code, [], meter)));
return { pattern: "parallel", findings: aggregate(results.flat()), meter };
```

The aggregator is where quality is won or lost: de-duplicate, merge severities, keep provenance, resolve conflicts.

### Supervisor / router

A cheap triage step (a small model at low effort, or rules) decides which specialists are relevant. The quality risk
is that the router skips an expert who was needed, so evaluate routing accuracy separately.

### Debate / critique

```ts
const first = await parallel(code, specialists);
const verdicts = await critique(code, first.findings, first.meter);   // critic challenges each finding
const kept = verdicts.filter((v) => v.keep).map((v) => v.finding);    // judge keeps defensible ones
```

This is an evaluator–optimizer pattern applied to agent output. Use it when false positives are expensive, such as
alert fatigue or noisy code-review bots.

### Blackboard

Agents watch a shared board and contribute when they can: findings, patches, tests, questions. A controller stops
when nobody contributes in a round (quiescence) or a round limit is hit. It's powerful for open-ended collaboration,
but needs strict bounds.

## Hierarchies and teams

Patterns nest. A supervisor can delegate to a sub-team that itself runs a debate, and an orchestrator can run a
pipeline where one stage fans out. Keep the hierarchy shallow (two levels is usually enough), and make every level
report structured results upward rather than raw transcripts.

# Communication and Shared State

## What agents exchange

| Channel | Content | Design guidance |
|---|---|---|
| Task brief | Goal, constraints, inputs, definition of done | Self-contained; the agent has no other context |
| Artefacts | Plans, specs, code, test results | Typed, versioned, stored outside prompts |
| Findings / messages | Structured results | JSON schemas (Zod), not free text |
| Shared state | Current status, decisions, open questions | Single source of truth with reducers |

## Design shared state deliberately

```ts
// Capstone C3 (LangGraph) — abbreviated
const PlatformState = Annotation.Root({
  requirement: Annotation<string>(),
  plan: Annotation<Plan | undefined>(),
  architecture: Annotation<ArchitectureDoc | undefined>(),
  artifacts: Annotation<Artifact[]>({ reducer: (a, b) => mergeByPath(a, b), default: () => [] }),
  reviews: Annotation<Review[]>({ reducer: (a, b) => a.concat(b), default: () => [] }),
  approvals: Annotation<Approval[]>({ reducer: (a, b) => a.concat(b), default: () => [] }),
  iteration: Annotation<number>({ reducer: (a, b) => a + b, default: () => 0 }),
  log: Annotation<LogEntry[]>({ reducer: (a, b) => a.concat(b), default: () => [] }),
});
```

Principles:

- **Shared vs private:** share decisions and artefacts; keep each agent's scratch reasoning private. That's what
  keeps contexts small.
- **Reducers for concurrency:** parallel agents writing the same key need merge semantics (append, merge by id).
- **Structured hand-offs:** a Zod-validated `ArchitectureDoc` is far more reliable than "the architect said…".
- **Provenance:** record which agent produced what, from which inputs (audit and debugging).
- **Immutable history:** checkpoints after every step allow replay and time travel (Book 07).

## Context briefs

Each agent receives a **brief** built from state: role, task, the relevant artefacts (not everything), constraints
and output schema. Writing good briefs is the multi-agent equivalent of prompt engineering, and the most common
place quality is lost.
