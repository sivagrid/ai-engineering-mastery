# 12 · AI Agents — An Agent Loop from Scratch

> Companion to **Book 09: AI Agents and Agentic AI**.

## Problem statement

Frameworks make agents look like magic. Production agents need things the demos skip: validated tools, budgets,
human approval for side effects, defences against injected instructions in tool output, memory that doesn't blow up
the context window, and a trace you can debug. This project implements an incident-investigation agent **from
first principles in ~300 lines**, with every safety mechanism tested. It runs offline with a deterministic reasoner,
or with Claude making the decisions.

## Learning objectives

1. Implement the agent loop: model decides → tools execute → observations return → repeat → answer.
2. Build a tool registry: Zod → JSON Schema, validation, timeouts, truncation, errors as results.
3. Bound runs with step and token budgets; handle refusals and model errors.
4. Require human approval for side-effecting tools (deny by default).
5. Apply guardrails: PII/secret redaction and flagging of injection-like tool output.
6. Manage short-term (windowing) and long-term (notes) memory.
7. Map a provider-neutral transcript to Claude's `tool_use` / `tool_result` format correctly.

## Architecture

```mermaid
flowchart TB
  U[Task] --> R[redact PII] --> L{Agent loop<br/>step ≤ maxSteps, tokens ≤ maxTokens}
  MEM[(NoteStore<br/>long-term notes)] -->|recall| L
  L --> M[[AgentModel<br/>IncidentReasoner · Claude · Scripted]]
  M -->|tool calls| AP{side effects?}
  AP -->|yes| H[ApprovalPolicy<br/>human / deny by default]
  AP -->|no| TR[ToolRegistry<br/>validate · timeout · truncate]
  H -->|approved| TR
  H -->|rejected| OBS[observation: rejected]
  TR --> G[guardToolOutput<br/>wrap + flag injection]
  G --> OBS
  OBS --> L
  M -->|no tool calls| A[Answer + trace + usage]
  L -. events .-> T[Trace: step · model · tool · approval · guardrail · stop]
```

## Technology stack

TypeScript (strict), Zod 4 (`z.toJSONSchema`), `@anthropic-ai/sdk` (Claude adapter), Vitest, tsx.

## Folder structure

```
12-ai-agents/
├── src/types.ts                # AgentMessage, ToolCall, ModelTurn, AgentModel, TraceEvent
├── src/agent.ts                # the loop: budgets, approvals, guardrails, tracing, memory
├── src/tools/registry.ts       # ToolRegistry, ApprovalPolicy (denyAll / approveAll)
├── src/tools/incident-tools.ts # get_metrics, get_recent_deploys, search_runbook, post_incident_note (side effect)
├── src/models/claude.ts        # ClaudeAgentModel adapter
├── src/models/scripted.ts      # test double
├── src/models/incident-reasoner.ts # deterministic offline policy (not an LLM)
├── src/guardrails.ts · memory.ts · factory.ts · demo.ts
└── test/agent.test.ts          # 17 tests
```

## Environment configuration

| Variable | Default | Notes |
|---|---|---|
| `LLM_PROVIDER` | `mock` | `anthropic` lets Claude choose the tool calls |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` / `ANTHROPIC_EFFORT` | — / `claude-opus-5-5` / `medium` | live mode |
| `APPROVE` | (prompt) | `yes` / `no` to answer approvals non-interactively |

## Installation & running

```bash
npm install
npm test
npm run demo                    # asks you to approve the side-effecting tool
APPROVE=no npm run demo         # see how the agent copes with a rejection
LLM_PROVIDER=anthropic npm run demo -- "Search latency doubled after lunch. Investigate."
```

## Example output (offline)

```
Task: Checkout is throwing errors for customers since this morning. Investigate and recommend an action. Reporter: jane.doe@example.com

  🛡️ input_redaction: 1 item(s) redacted
  🤖 First I'll check checkout metrics.
  🔧 get_metrics({"service":"checkout"}) -> {"errorRatePct":4.2,"p95Ms":1800}
  🤖 Error rate is 4.2%. Checking recent deploys.
  🔧 get_recent_deploys({"service":"checkout","hours":6}) -> [{"version":"v2025.12.06-3",...}]
  🤖 Deploy v2025.12.06-3 preceded the spike. Looking up the rollback runbook.
  🔧 search_runbook({"query":"rollback failed deployment"}) -> Rollback: run the pipeline rollback job ...
  🤖 Posting an incident note for the on-call channel.
  ✋ approval post_incident_note: granted
  🔧 post_incident_note(...) -> {"posted":true,"channel":"#inc-checkout"}

Status: completed | steps: 5 | tool calls: 4 | tokens: 2100+360
Answer:
Root cause (likely): deploy v2025.12.06-3 of checkout raised the error rate to 4.2%. Recommended action: roll back ...
```

## Key design decisions

- **Provider-neutral transcript** (`AgentMessage`) with adapters. The Claude adapter groups all `tool_result`s of a
  turn into one user message and answers every `tool_use`, including rejected ones.
- **Tools never throw into the loop.** Validation errors, unknown tools, timeouts and exceptions become `isError`
  observations the model can recover from (tested).
- **Deny-by-default approvals** for `sideEffects: true` tools. Rejection is reported back to the model, so the run still ends with an honest answer.
- **Budgets on everything:** steps, tokens, tool output size and history window.
- **Untrusted tool output** is wrapped in `<tool_output>` and scanned for injection phrases. This is a mitigation, not a guarantee (Book 11).
- **Trace events** are first-class: the demo UI, tests and any observability backend consume the same stream.

## Troubleshooting

| Problem | Fix |
|---|---|
| `max_steps` with Claude | Improve tool descriptions, give a clearer investigation order in the system prompt, or raise `maxSteps` |
| 400 about `tool_use` ids without `tool_result` | Every tool call must get a result in the next user message; the adapter handles it, so check custom changes |
| Approval prompt hangs in CI | Set `APPROVE=yes` or `APPROVE=no` |
| Memory recalls irrelevant notes | `NoteStore.recall` is keyword-based; swap in embeddings (project 05) |

## Exercises

1. Add a `create_rollback_ticket` side-effect tool and require **two** approvals (operator + service owner).
2. Implement a **planner step**: before the loop, ask the model for a numbered plan and include it in the system prompt; compare steps used.
3. Add a **cost budget** in dollars using the pricing table from project 03.
4. Replace keyword memory with embedding-based recall and test that "payments latency" recalls a note about "payments p95".
5. Run 10 incident prompts against Claude at `low` and `medium` effort; compare success, steps and tokens (a mini agent eval, Book 09).
6. Port the loop to the SDK's Tool Runner (project 03, example 04) and list what you gain and lose (approvals? budgets? tracing?).
