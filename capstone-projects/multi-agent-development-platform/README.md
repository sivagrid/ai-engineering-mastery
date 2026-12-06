# Capstone 3 · Multi-Agent AI Development Platform

> Builds on projects 10, 12, 15 and 16; theory in Books 07, 09 and 12.

## Problem statement

Turning a feature request into working, reviewed code involves several roles: product planning, architecture,
frontend, backend, QA and code review. Doing it with one giant prompt produces unreviewable output. This platform
orchestrates **six specialist agents** with LangGraph. They exchange **typed artefacts**, run in **parallel** where
possible, iterate on **review findings** within a budget, pause at **two human approval gates**, **checkpoint every
step** (runs survive restarts), and **log and evaluate** every run.

## Features

| Requirement | Implementation |
|---|---|
| Planning agent | `plan()` → user stories with acceptance criteria (Zod `Plan`) |
| Architect agent | `architect()` → entity, typed fields, endpoints per story, UI components, decisions (`ArchitectureDoc`) |
| Frontend agent | Typed API client + one component per story (`web/src/...`) |
| Backend agent | Zod schema + Express routes (`api/src/...`), fixes findings addressed to it |
| QA agent | One test per acceptance criterion + coverage report (`QaReport`) |
| Code review agent | Endpoint coverage, input validation, components, untested criteria, `any` → findings with an **owner** |
| Orchestration | LangGraph `StateGraph`: planner → architect → **gate** → frontend ∥ backend → qa → reviewer → fixes (bounded) → **gate** → END |
| Shared state | `Annotation.Root` with reducers (artefacts merged by path; reviews, approvals, logs appended) |
| Persistent checkpoints | `FileCheckpointSaver` (atomic JSON) under `runs/checkpoints.json`; restart-safe |
| Human approval | `interrupt()` at architecture and release; approve / reject with comment (feedback re-runs the architect) |
| Logging | Every node logged to state and `runs/<id>/log.jsonl` (node, agent, message, duration) |
| Evaluation | `evaluate()`: story/criteria coverage, open blocking findings, iterations, approvals, artefacts, agent calls, time |
| Output | Approved runs write the workspace to `runs/<id>/workspace/` (generated code **typechecks under strict TS**) |

## Architecture

```mermaid
flowchart TD
  S([START]) --> PL[planner]
  PL --> AR[architect]
  AR --> G1{{architecture_gate<br/>interrupt: human}}
  G1 -->|rejected + feedback| AR
  G1 -->|approved: fan-out| FE[frontend]
  G1 -->|approved: fan-out| BE[backend]
  FE --> QA[qa]
  BE --> QA
  QA --> RV[reviewer]
  RV -->|findings for owners, iteration < max| FE
  RV -->|findings for owners, iteration < max| BE
  RV -->|qa-only findings| QA
  RV -->|approved or budget spent| G2{{release_gate<br/>interrupt: human}}
  G2 -->|approved: write workspace| X([END])
  G2 -->|rejected| X
  CP[(FileCheckpointSaver<br/>runs/checkpoints.json)] -.-> PL & AR & G1 & FE & BE & QA & RV & G2
```

```mermaid
flowchart LR
  API[NestJS /runs API] --> DP[DevPlatform service]
  CLI[CLI demo / eval] --> DP
  DP --> G[LangGraph graph]
  G --> T{{AgentTeam}}
  T --> TT[TemplateTeam<br/>deterministic offline]
  T --> CT[ClaudeTeam<br/>structured outputs per role]
```

## Technology stack

`@langchain/langgraph` 1.7 (StateGraph, interrupt, Command, checkpoints), `@anthropic-ai/sdk` (streaming +
`zodOutputFormat`), NestJS 12, Zod 4, Vitest.

## Folder structure

```
multi-agent-development-platform/
├── data/requirements.json      # 3 sample feature requests
├── src/schemas.ts              # typed artefacts (Plan, ArchitectureDoc, Artifact, QaReport, Review, Approval, LogEntry)
├── src/agents/team.ts          # AgentTeam interface + TemplateTeam (deterministic)
├── src/agents/claude-team.ts   # ClaudeTeam (one structured Claude call per role)
├── src/graph.ts                # state, nodes, gates, routing, logging
├── src/file-checkpointer.ts    # durable checkpoints (from project 10)
├── src/platform.ts             # DevPlatform: start, status, approve, state, evaluate
├── src/api.module.ts · main.ts · cli.ts
└── test/                       # 10 tests (agents, orchestration paths, persistence, evaluation, e2e)
```

## Environment configuration

| Variable | Default | Notes |
|---|---|---|
| `LLM_PROVIDER` | `mock` | `anthropic` = every agent is Claude |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` | — / `claude-opus-5-5` | live mode |
| `RUNS_DIR` | `./runs` | checkpoints, logs, workspaces (gitignored) |
| `MAX_FIX_ITERATIONS` | `3` | review/fix loop budget |
| `PORT` | `3103` | |

## Installation & running

```bash
npm install
npm test
npm run demo       # one run with automatic approvals, prints the log
npm run eval       # all sample requirements, metrics table
npm start          # REST API
```

## Example output (`npm run demo`)

```
[run-e865f861] waiting for: architecture
  proposed endpoints: POST /api/tasks, GET /api/tasks, PATCH /api/tasks/:id/done
[run-e865f861] after build+review: waiting for release, iterations=2
  planner       3ms  3 stories
  architect     2ms  3 endpoints, 3 components
  backend       3ms  2 artifacts: api/src/tasks.schema.ts, api/src/tasks.routes.ts
  frontend      3ms  4 artifacts: web/src/api.ts, web/src/components/TaskForm.ts, ...
  qa            3ms  5 criteria covered, 0 missing
  reviewer      3ms  iteration 1: 1 findings, approved=false      <- "Request bodies are used without validation"
  backend       2ms  2 artifacts: ...                             <- fix routed to the owner
  qa            3ms  5 criteria covered, 0 missing
  reviewer      3ms  iteration 2: 0 findings, approved=true
[run-e865f861] status=released
{ storiesCoveredPct: 100, criteriaCoveredPct: 100, openBlockingFindings: 0, iterations: 2, humanApprovals: 2, artifacts: 7, agentCalls: 9 }
```

`npm run eval`:

```
│ 'tasks'     │ 'released' │ '100%' │ '100%' │ 0 │ 2 │ 7 │ 9 │
│ 'bookmarks' │ 'released' │ '100%' │ '100%' │ 0 │ 2 │ 7 │ 9 │
│ 'expenses'  │ 'released' │ '100%' │ '100%' │ 0 │ 2 │ 7 │ 9 │
```

## API

```bash
curl -s -X POST localhost:3103/runs -H "content-type: application/json" \
  -d '{"requirement":"A task tracker where users can create tasks with a title and due date, list tasks, and mark tasks as done."}'
# → { "runId": "run-1a2b3c4d", "status": "awaiting_approval", "waitingFor": "architecture", "pending": { "plan": {...}, "architecture": {...} } }

curl -s -X POST localhost:3103/runs/run-1a2b3c4d/approve -H "content-type: application/json" \
  -d '{"approved": false, "reviewer": "lead", "comment": "add pagination to the list endpoint"}'
# → architect re-runs with the feedback; still waitingFor "architecture"

curl -s -X POST localhost:3103/runs/run-1a2b3c4d/approve -H "content-type: application/json" -d '{"approved": true, "reviewer": "lead"}'
# → { "waitingFor": "release", "iteration": 2, "lastReview": { "approved": true, ... } }

curl -s localhost:3103/runs/run-1a2b3c4d/evaluation
curl -s localhost:3103/runs/run-1a2b3c4d/log
curl -s localhost:3103/runs/run-1a2b3c4d/artifacts
```

## Key design decisions

- **Typed artefacts, not transcripts:** every hand-off is a Zod schema, so agents are swappable and outputs testable.
- **Two human gates at the highest-leverage points:** architecture (cheapest to change) and release (accountability).
- **Ownership-based fix routing:** review findings name an owner; only those agents re-run, and the loop is bounded by `MAX_FIX_ITERATIONS`.
- **Parallel fan-out with fan-in:** frontend and backend run in the same superstep; QA waits for both.
- **Deterministic team for tests:** `TemplateTeam` models a realistic first-pass omission (missing validation), so
  the review→fix loop is exercised in every test run. `ClaudeTeam` plugs into the same graph.
- **Durability:** checkpoints after every node; a run can wait days at a gate and resume after restarts.
- **Workspace writes only after release approval**, confined to `runs/<id>/workspace/`.
- **Node names ≠ state keys:** LangGraph forbids it (hence `qaReport` in state, `qa` as the node).

## Troubleshooting

| Problem | Fix |
|---|---|
| `Mock planner understands requirements like ...` | The offline planner is heuristic; phrase requests like the samples or use `LLM_PROVIDER=anthropic` |
| `not waiting for approval` | Check `GET /runs/:id`; only runs paused at a gate accept approvals |
| Live run fails with `stop_reason=max_tokens` | Large outputs; reduce scope or raise `max_tokens` in `ClaudeTeam.call` |
| Stale runs after code changes | Delete `runs/` (checkpoints store state shapes) |

## Exercises

1. Add a **security agent** that runs in parallel with QA and contributes findings to the review.
2. Replace `FileCheckpointSaver` with the official Postgres checkpointer and run two API replicas.
3. Add a third gate: "QA sign-off" when coverage < 100%.
4. Make the reviewer a **debate** (Book 12): a second reviewer challenges findings before they're routed.
5. Run `LLM_PROVIDER=anthropic npm run eval` and compare iterations, cost and coverage with the template team.
6. Add a step that actually runs the generated tests in the workspace and feeds failures back to the backend agent.
