# 10 · LangGraph.js — Stateful Workflows, Checkpoints and Human Approval

> Companion to **Book 07, Part 2 (LangGraph)**. Verified with `@langchain/langgraph` 1.7.x on 2026-12-06.

## Problem statement

Real AI workflows aren't straight lines. They branch on conditions, loop until quality is acceptable, pause for a
human, survive restarts, and need an audit trail. LangGraph models a workflow as a **graph over shared state**, with
**checkpoints** after every step. This project builds a production-change approval workflow and a review loop, and
adds a file-based checkpointer so paused workflows survive a process restart.

## Learning objectives

1. Define graph state with `Annotation.Root` and reducers (append vs overwrite).
2. Add nodes, edges and conditional edges; route dynamically with `Command({ goto })`.
3. Pause with `interrupt()` for human approval and resume with `Command({ resume })`.
4. Persist state with a checkpointer (`MemorySaver`, plus a durable `FileCheckpointSaver`) using `thread_id`s.
5. Inspect and time-travel through state history with `getState` / `getStateHistory`.
6. Build cycles (an evaluator–optimizer loop) with an iteration budget.

## Architecture

```mermaid
flowchart TD
  S([START]) --> C[classify]
  C -->|low risk| E[execute]
  C -->|high risk| P[draft_plan]
  P --> H{{human_approval<br/>interrupt}}
  H -->|"Command(goto=execute)"| E
  H -->|"Command(goto=reject)"| R[reject]
  E --> N[notify]
  R --> N
  N --> X([END])
  CP[(Checkpointer<br/>MemorySaver / FileCheckpointSaver)] -.-> C & P & H & E & R & N
```

```mermaid
flowchart LR
  S([START]) --> W[write] --> V[review]
  V -->|not approved and iterations < max| W
  V -->|approved or budget spent| X([END])
```

## Technology stack

`@langchain/langgraph` (StateGraph, Annotation, interrupt, Command, MemorySaver), `@langchain/langgraph-checkpoint`
(types), Vitest, tsx. No LLM is required: nodes are plain functions, so you can swap in model calls.

## Folder structure

```
10-langgraph/
├── src/change-approval.ts   # state, nodes, graph builder, getInterrupts helper
├── src/review-loop.ts       # writer/reviewer cycle with iteration budget
├── src/file-checkpointer.ts # MemorySaver + atomic JSON snapshots
├── src/demo.ts
└── test/langgraph.test.ts   # 7 tests
```

## Environment configuration

None required. The demo writes checkpoints to `.checkpoints/demo.json` (gitignored).

## Installation & running

```bash
npm install
npm test
npm run demo
```

## Example output

```
1) High-risk change -> interrupt
   interrupt payload: {"question":"Approve high-risk change to payments?","request":"run database migration 042 (add index)","plan":[...]}
2) Simulated restart: new graph instance loads the checkpoint file and resumes with approval
   next node waiting: [ 'human_approval' ]
   final status: executed
   log:
     - classify: high risk
     - plan: drafted 5 steps
     - approval: approved by dba-on-call
     - execute: applied "run database migration 042 (add index)"
     - notify: payments change executed
3) Time travel: checkpoints for this thread (newest first)
   step=5 next=[] status=executed
   step=2 next=["human_approval"] status=pending
   ...
4) Review loop (evaluator-optimizer)
   draft 1: Fix rounding of shipping fees.
   review: start with a ticket id like ABC-123:; no trailing period in the subject
   draft 2: OPS-42: Fix rounding of shipping fees
   review: approved
```

## Example: pause and resume in an API

```ts
// POST /changes          -> graph.invoke({ request, service }, { configurable: { thread_id } })
//                           returns getInterrupts(result) to the UI if approval is needed
// POST /changes/:id/approve -> graph.invoke(new Command({ resume: { approved, reviewer } }), { configurable: { thread_id: id } })
```

## Key design decisions and gotchas (verified)

- **Node names must not equal state keys** (`plan` → `draft_plan`, `approval` → `human_approval`). LangGraph throws otherwise.
- **Reducers:** `log` appends (`old.concat(next)`), and `iterations` sums. Without a reducer, the last write wins.
- **Interrupts require a checkpointer and a `thread_id`.** The node re-runs from its start on resume, so keep code
  before `interrupt()` idempotent.
- **`__interrupt__` isn't in the TypeScript result type**: `getInterrupts()` wraps the cast in one place.
- **FileCheckpointSaver** subclasses `MemorySaver` and writes an atomic JSON snapshot after every `put`/`putWrites`.
  It's great for local development; use the official SQLite/Postgres checkpointers for production and concurrency.

## Troubleshooting

| Problem | Fix |
|---|---|
| `X is already being used as a state attribute` | Rename the node |
| Resume does nothing | Use the same `thread_id`; pass `new Command({ resume })` as the input |
| State lost after restart | `MemorySaver` is in-memory; use `FileCheckpointSaver` or a database saver |
| Readonly type errors in nodes | Don't return `as const` arrays for reducer channels |

## Exercises

1. Add a second approver for `payments` changes (two sequential interrupts) and record both reviewers.
2. Add a timeout: if approval isn't given within N minutes (simulated), route to `reject` automatically.
3. Replace `classifyRisk` with a Claude call using structured output, keeping the regex as a fallback.
4. Implement "edit and approve": the reviewer can modify the plan in the resume payload.
5. Fork from history: take a checkpoint before approval and resume it with a different decision (`graph.invoke(new Command(...), snapshot.config)`).
