# What Is an Agent

An **agent** is a system in which an LLM directs its own process: it decides which actions (tool calls) to take,
observes the results, and continues until the goal is met or it gives up. A **workflow**, by contrast, follows a path
that *your code* defines, with LLM calls at fixed points.

| | Workflow | Agent |
|---|---|---|
| Control flow | Predefined in code | Chosen by the model at runtime |
| Predictability | High | Lower |
| Cost & latency | Bounded, low | Variable, higher |
| Best for | Well-understood, decomposable tasks | Open-ended tasks whose steps can't be known in advance |
| Debugging | Straightforward | Requires tracing and evals |

Anthropic's guidance (*Building effective agents*) is to **start with the simplest thing that works**: a single
well-prompted call with retrieval and examples. Add workflows when that's not enough, and agents only when the task
genuinely needs model-driven exploration and the value justifies the cost.

## Before building an agent, check four things

1. **Complexity:** is the task multi-step and hard to specify in advance?
2. **Value:** does success justify higher cost and latency?
3. **Viability:** is the model actually good at this task type? (Prototype and measure.)
4. **Cost of error:** can mistakes be caught and recovered from (tests, review, rollback, approvals)?

If any answer is "no", use a simpler tier.

## Anatomy of an agent

```mermaid
flowchart LR
  G[Goal / task] --> LOOP{{Agent loop}}
  SYS[Instructions<br/>system prompt] --> LOOP
  LOOP <--> M[Model<br/>reasoning + tool selection]
  LOOP <--> T[Tools<br/>APIs · search · code · files]
  LOOP <--> MEM[Memory<br/>context · notes · state]
  GR[Guardrails<br/>budgets · approvals · validation] --- LOOP
  LOOP --> OUT[Result + trace]
```

# Workflow Patterns

These composable patterns, described in Anthropic's *Building effective agents*, cover most production needs
before you need a fully autonomous agent.

## 1. Prompt chaining

A fixed sequence of LLM calls, each processing the previous output. Add programmatic **gates** between steps
(validate, check length, run tests).

```mermaid
flowchart LR
  A[Outline] --> G1{gate:<br/>covers requirements?} --> B[Draft] --> C[Edit for tone] --> D[Final]
```

*Use when* the task splits cleanly into steps. You trade latency for accuracy per step.

## 2. Routing

Classify the input, then send it to a specialised prompt, model or tool chain.

```mermaid
flowchart LR
  IN[Ticket] --> R{Router<br/>Haiku, low effort}
  R -->|billing| B[Billing prompt]
  R -->|technical| T[Technical prompt + KB search]
  R -->|hard / ambiguous| O[Opus, higher effort]
```

*Use when* inputs fall into distinct categories that are better handled separately. It's also a cost lever: cheap
models for easy cases.

## 3. Parallelisation

- **Sectioning:** split the task into independent parts run in parallel (e.g. one call checks security, another checks performance).
- **Voting:** run the same task several times and aggregate (e.g. three independent vulnerability reviews; flag if any finds an issue).

*Use when* sub-tasks are independent, or when diverse attempts raise confidence.

## 4. Orchestrator–workers

A central LLM breaks the task down *dynamically*, delegates sub-tasks to workers, and synthesises their results.

```mermaid
flowchart TB
  O[Orchestrator<br/>plans sub-tasks] --> W1[Worker: file A]
  O --> W2[Worker: file B]
  O --> W3[Worker: tests]
  W1 & W2 & W3 --> S[Orchestrator<br/>synthesises]
```

*Use when* you can't predict the sub-tasks in advance (e.g. which files a change touches).

## 5. Evaluator–optimizer

One call generates, another evaluates against criteria and gives feedback, and the loop repeats until the criteria
pass or a budget is spent. Project 10's review loop implements it with LangGraph.

*Use when* clear evaluation criteria exist and iteration measurably improves results.

## 6. Autonomous agent

The model operates in a loop with tools and environment feedback, deciding each step. It's powerful for open-ended
problems such as coding, research and investigations, but needs the guardrails described in this book.

# The Agent Loop

## Pseudocode

```text
messages = [task]
for step in 1..maxSteps:
    turn = model(system, messages, tools)
    messages.append(turn)
    if turn.refused: stop(refused)
    if no tool calls: return turn.text            # done
    if budget exceeded: stop(budget)
    for call in turn.toolCalls (in parallel):
        if call needs approval and not approved: result = "rejected by human"
        else: result = execute(validate(call))     # errors become results, not exceptions
        messages.append(tool_result(call.id, guard(result)))
stop(max_steps)
```

## The TypeScript implementation (project 12)

```ts
for (let step = 1; step <= maxSteps; step++) {
  const turn = await model.next(system, windowMessages(messages, maxMessages), tools.specs());
  usage.inputTokens += turn.usage.inputTokens;
  usage.outputTokens += turn.usage.outputTokens;
  messages.push({ role: "assistant", content: turn.text, toolCalls: turn.toolCalls });
  if (turn.stopReason === "refusal") return finish("refused", ...);
  if (!turn.toolCalls.length) return finish("completed", "final answer", turn.text, step);
  if (usage.inputTokens + usage.outputTokens > maxTokens) return finish("budget_exceeded", ...);

  const results = await Promise.all(turn.toolCalls.map(async (call) => {
    if (tools.requiresApproval(call.name)) {
      const decision = await approve({ name: call.name, input: call.input });
      if (!decision.approved) return { call, content: `Not executed: a human rejected this action ...`, isError: true };
    }
    const result = await tools.execute(call.name, call.input);          // validated, timed out, truncated
    const safe = guardToolOutput(call.name, redact(result.content).text); // untrusted output wrapped + scanned
    return { call, content: safe.content, isError: result.isError };
  }));
  for (const r of results) messages.push({ role: "tool", toolCallId: r.call.id, name: r.call.name, content: r.content, isError: r.isError });
}
```

## Essential properties

| Property | Why | Project 12 |
|---|---|---|
| Every tool call gets a result | The Claude API requires a `tool_result` for each `tool_use` | Rejections and errors still produce results |
| Bounded steps and tokens | Agents can loop or wander | `maxSteps`, `maxTokens` |
| Errors as observations | The model can retry with fixed input | `ToolRegistry.execute` never throws |
| Deterministic tests | Agents are otherwise hard to test | `ScriptedModel`, `IncidentReasoner` |
| Full trace | Debugging and evaluation | `TraceEvent` stream |
| Provider-neutral core | Swap models and SDKs | `AgentModel` + adapters |

## Using SDK helpers instead

The Anthropic SDK's **Tool Runner** (`client.beta.messages.toolRunner`) runs the loop for tools you define, with
per-turn hooks (project 03, example 04). LangChain's `createAgent` and LangGraph build the loop on a graph (Book 07).
Write your own loop when you need custom approvals, budgets or tracing semantics, or simply to understand what
happens inside the helpers.

# Tool Design

Tools are the agent's interface to the world. Designing them well matters as much as the prompt. Anthropic's
*Writing effective tools for agents* treats tools as a new kind of software: written for non-deterministic users.

## Principles

1. **Few, high-level tools** that map to how a person would accomplish tasks (`get_recent_deploys(service)` rather
   than `list_all_events` + client-side filtering).
2. **Clear names and descriptions:** what it does, *when* to use it, what it returns, and its limits. Namespacing
   helps when there are many (`github_create_issue`).
3. **Constrained inputs:** enums, ranges, required fields, `strict: true` / Zod validation.
4. **Concise, meaningful outputs:** return only what the next step needs. Prefer human-readable identifiers and
   summaries; paginate large results; offer a detail level (`concise | detailed`).
5. **Actionable errors:** "Unknown service 'chekout'. Did you mean 'checkout'? Valid: checkout, payments, search."
6. **Mark side effects** and enforce approval in code (project 12's `sideEffects: true`).
7. **Idempotency** where possible (client-supplied idempotency keys for create operations).
8. **Evaluate tools with the model:** run realistic tasks and read transcripts. Confusion shows up as wrong tools,
   repeated calls or malformed inputs.

## Example: before and after

| Before | After |
|---|---|
| `query(sql: string)` | `get_error_rate(service, window_minutes)` and `get_latency_p95(service, window_minutes)` |
| Returns 2,000 rows of raw JSON | Returns `{ "errorRatePct": 4.2, "baselinePct": 0.3, "since": "09:10" }` |
| Error: `500 Internal Server Error` | Error: `"No metrics for 'chekout' — valid services: checkout, payments, search"` |

# Memory

| Type | What | Implementation options |
|---|---|---|
| Working memory | The current conversation and tool results | Message list with windowing, trimming, compaction |
| Scratchpad / plan | The agent's notes on progress | A `NOTES.md` or todo list the agent edits; state fields in LangGraph |
| Long-term semantic | Facts and preferences across sessions | Vector store or key-value notes, retrieved per task (project 12's `NoteStore`) |
| Episodic | Records of past runs and outcomes | Trace store; "what happened last time we saw this alert" |
| Procedural | How to do things | Skills, runbooks, CLAUDE.md (Book 10) |

## Managing the context window

- **Window and trim:** keep the task, the recent turns and short tool outputs (project 12's `windowMessages` never
  orphans a tool result).
- **Summarise / compact:** replace old turns with a summary. Claude's API offers server-side compaction (beta).
- **Clear stale tool results:** API context editing can drop old tool outputs automatically.
- **Offload to files:** for long tasks, have the agent write progress notes and re-read them, which survives compaction and restarts.
- **Sub-agents:** delegate exploration to a fresh context and return only a summary (Book 10, Book 12).

Claude also provides a client-side **memory tool** (`memory_20250818`) that lets the model read and write files in a
memory directory you host, a standard way to persist learnings across conversations.

# Planning and Reflection

## Planning

- **Implicit:** modern reasoning models plan internally (adaptive thinking). Give them the goal, constraints and success criteria.
- **Explicit plan-then-execute:** ask for a numbered plan first, validate it in code or with a human, then execute
  step by step. This improves controllability and makes progress visible.
- **Re-planning:** when an observation invalidates the plan (e.g. no recent deploys), revise it instead of pushing on.

## Reflection and verification

- **Self-check against criteria:** "Before answering, verify each claim against a tool result."
- **Environment feedback:** the strongest signal is objective. Tests pass, the query returns rows, the page renders.
- **External evaluator:** a separate reviewer prompt or agent (evaluator–optimizer), which avoids the writer's blind spots.

## Stopping well

Agents should stop when (a) the goal is met, (b) they're blocked and need a human, or (c) a budget is exhausted, and
in each case report honestly what was and wasn't done. Project 12's agent answers even after an approval rejection,
and says the note wasn't posted.
