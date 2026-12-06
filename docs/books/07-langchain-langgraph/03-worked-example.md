# Worked Example: A Tool-Calling Agent Graph by Hand

`createAgent` hides the agent loop. Building it yourself in LangGraph shows exactly what happens, and lets you add
custom steps such as approvals, budgets and guardrails between the model and the tools.

## The loop as a graph

```mermaid
flowchart LR
  S([START]) --> A[agent<br/>model.bindTools]
  A -->|tool_calls present| G{guard<br/>risky tool?}
  G -->|safe| T[tools<br/>ToolNode]
  G -->|risky| H{{approve<br/>interrupt}}
  H -->|approved| T
  H -->|rejected| A
  T --> A
  A -->|no tool_calls| X([END])
```

## Step 1 — State and model

```ts
import { MessagesAnnotation, StateGraph, START, END, interrupt, Command, MemorySaver } from "@langchain/langgraph";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { ChatAnthropic } from "@langchain/anthropic";
import { AIMessage, ToolMessage } from "@langchain/core/messages";

const tools = [lookupService, errorBudget, restartService];   // tool() definitions (project 09 style)
const model = new ChatAnthropic({ model: "claude-opus-5-5", maxTokens: 4096 }).bindTools(tools);
```

`MessagesAnnotation` provides a `messages` key whose reducer appends new messages and replaces messages with the same
id, which is the standard conversation state.

## Step 2 — Nodes

```ts
async function agent(state: typeof MessagesAnnotation.State) {
  const response = await model.invoke([
    { role: "system", content: "You are an SRE assistant. Use tools for facts. Ask before restarting services." },
    ...state.messages,
  ]);
  return { messages: [response] };
}

const toolNode = new ToolNode(tools);   // executes every tool_call in the last AI message, returns ToolMessages

const RISKY = new Set(["restart_service"]);

function route(state: typeof MessagesAnnotation.State) {
  const last = state.messages.at(-1) as AIMessage;
  if (!last.tool_calls?.length) return END;
  return last.tool_calls.some((c) => RISKY.has(c.name)) ? "approve" : "tools";
}

function approve(state: typeof MessagesAnnotation.State) {
  const last = state.messages.at(-1) as AIMessage;
  const decision = interrupt({ toolCalls: last.tool_calls }) as { approved: boolean; reason?: string };
  if (decision.approved) return new Command({ goto: "tools" });
  // Tell the model the call was rejected, so it can respond gracefully.
  const rejections = last.tool_calls!.map((c) => new ToolMessage({ tool_call_id: c.id!, content: `Rejected by operator: ${decision.reason ?? "no reason"}` }));
  return new Command({ goto: "agent", update: { messages: rejections } });
}
```

Every `tool_use` must be answered by a tool result. The rejection path returns `ToolMessage`s for each call, so
the conversation stays valid for the Claude API.

## Step 3 — Assemble and compile

```ts
export const opsAgent = new StateGraph(MessagesAnnotation)
  .addNode("agent", agent)
  .addNode("tools", toolNode)
  .addNode("approve", approve, { ends: ["tools", "agent"] })
  .addEdge(START, "agent")
  .addConditionalEdges("agent", route, ["tools", "approve", END])
  .addEdge("tools", "agent")
  .compile({ checkpointer: new MemorySaver() });
```

## Step 4 — Run, stream and resume

```ts
const config = { configurable: { thread_id: "incident-881" }, recursionLimit: 12 };

for await (const update of await opsAgent.stream(
  { messages: [{ role: "user", content: "Payments error rate is 3%. Who owns it, and restart it if the error budget is gone." }] },
  { ...config, streamMode: "updates" },
)) {
  console.log(Object.keys(update)[0], JSON.stringify(update).slice(0, 120));
}

const state = await opsAgent.getState(config);
if (state.next.includes("approve")) {
  // show state.tasks[0].interrupts[0].value to an operator, then:
  await opsAgent.invoke(new Command({ resume: { approved: false, reason: "change freeze" } }), config);
}
```

Stream modes: `"values"` (full state after each step), `"updates"` (each node's partial update), `"messages"`
(LLM tokens as they're generated) and `"debug"`.

## Step 5 — Budgets and guardrails

| Concern | Where to enforce it |
|---|---|
| Max steps | `recursionLimit` per invocation, plus an explicit counter in state |
| Max cost | Accumulate `usage_metadata` from AI messages in state; route to END when over budget |
| Dangerous tools | A guard node or interrupt before `tools` (as above) |
| Input validation | Zod schemas in `tool()` (invalid args raise before execution) |
| Output policy | A node after `agent` that checks the final answer (PII, tone, required citations) |

## Step 6 — Test it without a model

Replace `model` with a fake that emits scripted tool calls (Part 1, "Testing without a model"), run the graph with
`MemorySaver`, and assert on:

- which nodes ran (`getStateHistory`),
- that `approve` interrupts on `restart_service`,
- that rejection produces `ToolMessage`s and a final answer,
- that `recursionLimit` stops a model that calls tools forever.

# Observability for LangChain and LangGraph

## Callbacks

Every Runnable accepts callbacks for start/end/error events of chains, models, tools and retrievers:

```ts
await chain.invoke(input, {
  callbacks: [{
    handleChatModelStart: (_llm, messages) => log.debug({ messages }, "model start"),
    handleLLMEnd: (output) => log.info({ usage: output.llmOutput }, "model end"),
    handleToolError: (err) => log.error({ err }, "tool failed"),
  }],
});
```

Project 09's RAG test uses `handleChatModelStart` to assert that the retrieved context reached the model.

## Tracing

LangSmith (LangChain's hosted tracing and eval product) captures nested runs automatically when its environment
variables are set (see the LangSmith docs for the current names). OpenTelemetry-based tracing and the provider's own
request IDs and usage fields are framework-neutral alternatives (Book 11). Whatever you use, record per request:
inputs, retrieved documents, prompts, tool calls, outputs, token usage, latency and errors.

## Debugging checklist

1. Print the graph: `graph.getGraph().drawMermaid()` returns Mermaid text you can paste into a Markdown file.
2. Inspect `getState(config)` at a pause: values, `next` and pending interrupts.
3. Walk `getStateHistory` to find the step where state went wrong.
4. Re-run from a checkpoint with modified state to test a fix (time travel).
