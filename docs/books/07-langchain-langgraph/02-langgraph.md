# LangGraph Concepts

Chains are directed and acyclic. Real workflows need **branches**, **loops**, **pauses for humans**, **recovery
after crashes** and an **audit trail**. LangGraph models an application as a graph whose nodes read and update a
shared, typed **state**, with a **checkpoint** saved after every step.

| Concept | Meaning |
|---|---|
| State | A typed object shared by all nodes (`Annotation.Root`) |
| Node | A function `(state) => partialUpdate` (sync or async) |
| Edge | A fixed transition from one node to the next |
| Conditional edge | A router function chooses the next node from the state |
| Reducer | How a node's update merges into a state key (overwrite, append, sum, …) |
| Checkpointer | Persists state after each step, enabling resume, interrupts and time travel |
| Thread | A conversation or workflow instance identified by `thread_id` |
| Interrupt | Pause execution and wait for external input |
| Command | Return value that updates state *and* chooses the next node, or resumes an interrupt |
| Send | Fan out work to parallel node invocations (map-reduce) |

```mermaid
flowchart TD
  S([START]) --> C[classify]
  C -->|low risk| E[execute]
  C -->|high risk| P[draft_plan]
  P --> H{{human_approval<br/>interrupt}}
  H -->|approved| E
  H -->|rejected| R[reject]
  E --> N[notify]
  R --> N
  N --> X([END])
```

# State and Reducers

```ts
import { Annotation } from "@langchain/langgraph";

export const ChangeState = Annotation.Root({
  request: Annotation<string>(),                                       // last write wins
  risk: Annotation<"low" | "high">(),
  plan: Annotation<string[]>({ reducer: (_old, next) => next, default: () => [] }),
  status: Annotation<"pending" | "executed" | "rejected">({ reducer: (_o, n) => n, default: () => "pending" }),
  log: Annotation<string[]>({ reducer: (old, next) => old.concat(next), default: () => [] }),  // append
});
```

Nodes return **partial updates**; LangGraph merges them with the reducers:

```ts
export function classifyRisk(state: typeof ChangeState.State) {
  const risk: "low" | "high" = HIGH_RISK.test(state.request) ? "high" : "low";
  return { risk, log: [`classify: ${risk} risk`] };   // log is appended, not replaced
}
```

`MessagesAnnotation` is a prebuilt state with a `messages` key and a reducer that appends messages and merges by
id, which is the standard state for chat agents.

# Routing and Loops

## Conditional edges

```ts
new StateGraph(ChangeState)
  .addNode("classify", classifyRisk)
  .addNode("draft_plan", draftPlan)
  .addNode("execute", execute)
  .addEdge(START, "classify")
  .addConditionalEdges("classify", (s) => (s.risk === "high" ? "draft_plan" : "execute"), ["draft_plan", "execute"])
```

The third argument lists the possible destinations, for graph validation and visualisation.

> **Gotcha (verified):** a node name can't equal a state key. A node called `plan` with a `plan` state key throws
> `plan is already being used as a state attribute`.

## Routing from inside a node with Command

```ts
return new Command({ update: { approval: decision }, goto: decision.approved ? "execute" : "reject" });
// and declare possible targets: .addNode("human_approval", humanApproval, { ends: ["execute", "reject"] })
```

## Cycles: the evaluator–optimizer loop

```ts
new StateGraph(LoopState)
  .addNode("write", writeNode)
  .addNode("review", reviewNode)
  .addEdge(START, "write")
  .addEdge("write", "review")
  .addConditionalEdges("review", (s) => (s.approved || s.iterations >= max ? END : "write"), ["write", END])
  .compile();
```

**Always bound loops** with an iteration budget, plus LangGraph's own recursion limit (configurable per invocation)
as a backstop.

## Parallelism

Two edges leaving one node run their targets in parallel (fan-out). A node with multiple incoming edges waits for
all of them (fan-in). `Send` creates a dynamic number of parallel tasks, such as one reviewer per file (Book 12).

# Persistence and Checkpoints

Compile with a checkpointer and pass a `thread_id`:

```ts
const graph = builder.compile({ checkpointer: new MemorySaver() });
const config = { configurable: { thread_id: "change-1234" } };
await graph.invoke({ request: "run database migration 042", service: "payments" }, config);
const snapshot = await graph.getState(config);       // values, next nodes, tasks, interrupts
for await (const s of graph.getStateHistory(config)) console.log(s.metadata?.step, s.next);
```

Checkpointers enable:

- **Conversation memory** per thread.
- **Fault tolerance**: resume from the last successful step after a crash.
- **Human-in-the-loop**: pause indefinitely, resume later, even in a different process.
- **Time travel**: inspect earlier states, or fork a run from a past checkpoint.

## Choosing a checkpointer

| Saver | Use |
|---|---|
| `MemorySaver` | Tests and demos (lost on restart) |
| `FileCheckpointSaver` (project 10) | Local single-process persistence; teaching tool |
| Official SQLite saver (`@langchain/langgraph-checkpoint-sqlite`) | Single-node apps (native `better-sqlite3`) |
| Official Postgres saver (`@langchain/langgraph-checkpoint-postgres`) | Production, multi-instance |

Project 10's saver subclasses `MemorySaver` and atomically snapshots its storage to JSON after every write. The test
suite simulates a restart while a workflow waits for approval.

# Human-in-the-Loop

```ts
export function humanApproval(state: ChangeStateT) {
  const decision = interrupt({ question: `Approve high-risk change to ${state.service}?`, plan: state.plan }) as Decision;
  return new Command({ update: { approval: decision }, goto: decision.approved ? "execute" : "reject" });
}

// First call pauses and returns the interrupt payload:
const first = await graph.invoke({ request, service }, config);
getInterrupts(first);            // [{ value: { question, plan } }]
// Later (another HTTP request, another process):
await graph.invoke(new Command({ resume: { approved: true, reviewer: "dba-on-call" } }), config);
```

```mermaid
sequenceDiagram
  participant UI
  participant API
  participant Graph
  participant Store as Checkpointer
  UI->>API: POST /changes
  API->>Graph: invoke(input, thread)
  Graph->>Store: save checkpoint (paused at human_approval)
  Graph-->>API: __interrupt__ payload
  API-->>UI: "approval needed" + plan
  UI->>API: POST /changes/:id/approve
  API->>Graph: invoke(Command{resume}, thread)
  Graph->>Store: load + continue
  Graph-->>API: final state
```

Important behaviours:

- On resume, the interrupted node **re-runs from its beginning**, and `interrupt()` returns the resume value. Keep
  side effects before `interrupt()` idempotent, or move them to a separate node.
- Patterns: approve/reject, edit the state before continuing, review a tool call before execution, collect missing input.
- LangChain v1's `humanInTheLoopMiddleware` provides tool-call approval for `createAgent` agents.

# Multi-Agent Graphs

LangGraph is a common substrate for multi-agent systems (Book 12):

| Pattern | Graph shape |
|---|---|
| Supervisor | A router node calls specialist sub-graphs/agents and decides who acts next |
| Pipeline / handoff | Fixed sequence of specialists (plan → design → implement → test → review) |
| Map-reduce | `Send` one task per item to parallel workers, then aggregate |
| Hierarchical | Sub-graphs as nodes (each team is a graph) |

State design is the hardest part: decide what is shared (requirements, plan, artefacts, decisions) and what is
private to each agent (its scratch messages). Capstone C3 builds a supervisor + pipeline platform with planner,
architect, frontend, backend, QA and reviewer agents, persistent checkpoints, and human approval gates.

# Frameworks vs Plain Code

You've now seen the same ideas implemented three ways: plain TypeScript (projects 02, 03, 08, 12), LangChain (09)
and LangGraph (10).

| Concern | Plain TypeScript + SDK | LangChain / LangGraph |
|---|---|---|
| Control over requests | Complete; every provider feature available on day one | Through abstractions; new features may lag |
| Boilerplate | More | Less (parsers, retries, streaming, tool loops) |
| Provider portability | You build the abstraction (project 02's `LlmProvider`) | Built in |
| Durable workflows, interrupts, time travel | You build it (state machine + persistence) | Built in (LangGraph) |
| Debuggability | Plain stack traces | More layers; tracing tools help |
| Dependency churn | SDK only | Several fast-moving packages |

Guidance:

- **Simple LLM features** (one or two calls, RAG with your own retriever): the SDK plus small, well-tested functions.
- **Durable multi-step workflows with human approval and branching:** LangGraph earns its keep, since checkpointing and
  interrupts are hard to build well.
- **Many providers or many integrations:** LangChain's adapters save time.
- **Either way:** keep business logic in plain functions (project 10's nodes are plain functions), so it stays
  testable and portable.

