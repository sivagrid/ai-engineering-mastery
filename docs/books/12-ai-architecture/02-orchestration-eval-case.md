# Orchestration with LangGraph

LangGraph (Book 07) maps naturally onto multi-agent systems: **agents are nodes**, **shared state is the graph
state**, **routing is conditional edges or `Command`**, and **checkpoints** give durability and human-in-the-loop.

```mermaid
flowchart TD
  S([START]) --> PL[planner]
  PL --> AR[architect]
  AR --> G1{{human gate:<br/>approve architecture}}
  G1 -->|approved| FE[frontend]
  G1 -->|approved| BE[backend]
  G1 -->|changes requested| AR
  FE --> QA[qa]
  BE --> QA
  QA --> RV[reviewer]
  RV -->|issues & iteration < max| FIX{route fixes}
  FIX --> FE
  FIX --> BE
  RV -->|clean| G2{{human gate:<br/>approve release}}
  G2 --> X([END])
```

## Implementation sketch

```ts
const graph = new StateGraph(PlatformState)
  .addNode("planner", plannerNode)
  .addNode("architect", architectNode)
  .addNode("architecture_gate", approvalGate("architecture"), { ends: ["architect", "frontend", "backend"] })
  .addNode("frontend", frontendNode)
  .addNode("backend", backendNode)
  .addNode("qa", qaNode)
  .addNode("reviewer", reviewerNode)
  .addNode("release_gate", approvalGate("release"), { ends: [END, "frontend", "backend"] })
  .addEdge(START, "planner")
  .addEdge("planner", "architect")
  .addEdge("architect", "architecture_gate")
  .addEdge("frontend", "qa")
  .addEdge("backend", "qa")
  .addEdge("qa", "reviewer")
  .addConditionalEdges("reviewer", routeAfterReview, ["frontend", "backend", "release_gate"])
  .compile({ checkpointer });
```

Key techniques:

- **Fan-out with parallel edges**: the gate routes to both `frontend` and `backend` with `Command({ goto: ["frontend", "backend"] })`, and `qa` waits for both.
- **Bounded fix loops**: `routeAfterReview` checks `state.iteration < maxIterations`.
- **Agents as plain functions**: each node calls an `AgentRunner` (Claude or deterministic mock) and returns a typed
  state update, so nodes are unit-testable without the graph.
- **Sub-graphs**: a complex agent (e.g. backend with its own implement-test loop) can be a compiled sub-graph used as a node.

Capstone C3 implements this design with persistent checkpoints (file-based saver), approval gates, logging and an
evaluation harness.

## Plain-code alternative

Project 15 implements patterns without a framework. That's ideal for short-lived, in-request coordination. Choose
LangGraph when you need durability (pause for days), human gates, time travel, or complex branching.

# Human Approval in Multi-Agent Systems

## Where to put gates

| Gate | Why |
|---|---|
| After planning / architecture | Cheapest point to correct direction |
| Before external side effects | Deploys, emails, payments, data changes |
| Before merging generated code | Accountability; security |
| When agents disagree or confidence is low | Escalation instead of a guess |

## Designing good approval UX

- Show **what** will happen (diff, plan, payload), **why** (agent rationale), and **impact** (files, systems, cost).
- Offer **approve**, **reject with reason**, and **edit then approve**.
- Persist decisions with who, when and what, as part of the audit trail.
- Time out safely: no decision means no action.

```ts
function approvalGate(stage: "architecture" | "release") {
  return (state: State) => {
    const decision = interrupt({ stage, summary: summarise(state, stage) }) as Approval;
    const update = { approvals: [{ ...decision, stage, at: new Date().toISOString() }] };
    if (!decision.approved) return new Command({ update, goto: stage === "architecture" ? "architect" : ["frontend", "backend"] });
    return new Command({ update, goto: stage === "architecture" ? ["frontend", "backend"] : END });
  };
}
```

# Evaluating Multi-Agent Systems

Evaluate at three levels:

| Level | What | How |
|---|---|---|
| **Agent** | Does each specialist do its job? | Per-agent eval sets (project 15's specialists, project 14's planted-defect reviews) |
| **Coordination** | Routing accuracy, hand-off fidelity, aggregation quality, loop termination | Trace analysis; synthetic scenarios with known correct routes |
| **System** | End-to-end task success, cost, latency, human interventions | Task suite with verifiable outcomes, run repeatedly |

## Metrics

- Task success rate (verifiable end state: tests pass, spec satisfied).
- Precision/recall of findings (review systems).
- Calls, tokens and cost per successful task; latency p50/p95.
- Iterations used, and the rate of hitting the iteration budget.
- Human intervention rate, and the approval rejection rate per gate.
- Consistency across repeated runs.

## Logging for evaluation

Log every node execution with: run id, node, agent model, input artefact ids, output summary, tokens, latency,
errors. Capstone C3 writes JSONL logs and a run summary that an evaluator script scores.

# Failure Modes and Mitigations

| Failure | Symptom | Mitigation |
|---|---|---|
| **Error propagation** | A wrong plan leads every downstream agent astray | Early human gate; validate artefacts with schemas; reviewer agents |
| **Infinite / long loops** | Fix → review → fix forever | Iteration budgets; detect repeated identical outputs; escalate |
| **Lost context in hand-offs** | Implementer ignores a constraint the planner knew | Structured briefs that include constraints; checklists in schemas |
| **Duplicate or conflicting work** | Two agents edit the same file | Clear ownership (paths per agent); merge reducers; conflict detection |
| **Over-delegation** | Many agents for a simple task; cost explodes | Start single-agent; justify each split with metrics |
| **Echo chambers** | Critic always agrees with the proposer | Different prompts/models for critic; require evidence |
| **Router mistakes** | Needed specialist skipped | Evaluate routing; fallback "run all" on low confidence |
| **Prompt injection across agents** | Untrusted content read by one agent steers another | Treat inter-agent messages as data; least privilege; schemas |
| **Non-determinism** | Results vary run to run | Repeated-run evals; structured outputs; seeds where available; checkpoints for replay |

# Case Study: A Multi-Agent Development Platform

Capstone C3 turns a feature request into a planned, designed, implemented, tested and reviewed change, with humans
approving the architecture and the release.

## Agents

| Agent | Responsibility | Output (validated schema) |
|---|---|---|
| Planner | Break the requirement into user stories and acceptance criteria | `Plan` |
| Architect | Choose components, API contract, data model; record decisions | `ArchitectureDoc` |
| Frontend | Generate UI code for the stories | `Artifact[]` under `web/` |
| Backend | Generate API code, data access and tests | `Artifact[]` under `api/` |
| QA | Derive test cases from acceptance criteria and check coverage | `QaReport` |
| Reviewer | Review artefacts against standards and the architecture | `Review` with findings |

## Flow and controls

1. **Planner → Architect.** Architecture is presented at **gate 1**.
2. **Frontend ∥ Backend.** Each owns a path prefix, so there are no conflicts.
3. **QA → Reviewer.** Blocking findings route back to the owning agent, at most N iterations.
4. **Gate 2** shows the full artefact list, QA report and review. Approval ends the run.
5. **Persistence:** checkpoints after every node, so a run can wait at a gate for days.
6. **Logging & evaluation:** JSONL per run; an evaluator checks that acceptance criteria are covered, findings are resolved, and records cost.

## What makes it realistic

- Typed artefacts instead of chat transcripts.
- Deterministic offline agents for tests, with Claude in live mode behind the same interface.
- Clear ownership and bounded loops.
- Human control at the two most leveraged points.

