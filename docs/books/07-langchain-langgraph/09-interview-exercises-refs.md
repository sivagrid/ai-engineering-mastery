# Interview Questions and Answers

**1. What is LCEL and why does it matter?**
A composition model where every component is a Runnable with `invoke/batch/stream`, and `.pipe()` composes them.
Chains get streaming, batching, retries and fallbacks uniformly.

**2. When would you choose LangGraph over a LangChain chain?**
When the workflow branches, loops, pauses for humans, must survive restarts, or involves multiple agents with shared
state. Chains are fine for linear pipelines.

**3. Explain reducers in LangGraph.**
They define how a node's partial update merges into a state key: overwrite (default), append, sum or a custom merge.
They're essential when parallel nodes write the same key.

**4. How does human-in-the-loop work in LangGraph?**
A node calls `interrupt(payload)`. The checkpointer saves state and the caller receives the payload. Later,
`invoke(new Command({ resume: value }), sameThread)` re-runs the node and `interrupt()` returns the value. It requires
a checkpointer and a `thread_id`.

**5. What does a checkpointer give you?**
Per-thread persistence after every step: memory, crash recovery, pause and resume across processes, state
inspection, time travel and forking.

**6. What are the risks of using frameworks for LLM apps?**
API churn, hidden request details, abstraction overhead, and lagging support for new provider features. Mitigate by
pinning versions, keeping logic in plain functions and testing with fakes.

**7. How do you test LangChain/LangGraph code without calling a model?**
`FakeListChatModel` for scripted text, `FakeToolCallingModel` for scripted tool calls, plain-function nodes,
`MemorySaver`, and assertions on state and history.

**8. Why bound loops in agent graphs?**
LLM-driven loops can fail to converge, which burns tokens and time. Use an explicit iteration budget in state plus
the recursion limit as a backstop.

# Exercises and Solutions

## Exercise 1 — Fallback chain
Wrap the summary chain with `.withFallbacks([cheaperChain])` and simulate a primary failure with a model that throws.
**Solution sketch:** `const robust = primary.withFallbacks([fallback]);` and assert that the fallback's output is
returned when the primary throws.

## Exercise 2 — Structured triage with withStructuredOutput
In live mode, replace the JSON parser with `model.withStructuredOutput(Incident)`. Compare failure rates across 20
messy incident reports.

## Exercise 3 — Two approvers
Extend the change graph so `payments` changes need both `dba` and `security` approval (two interrupts).
**Solution sketch:** add `approvals: string[]` with an append reducer, and a node that loops back to `human_approval`
until both roles are present, or rejects on any "no".

## Exercise 4 — Approval timeout
Add `requestedAt` to state and a `checkTimeout` path: if resumed after N minutes without a decision, route to `reject`.

## Exercise 5 — Map-reduce review
Use `Send` to review each file of a diff in parallel with a reviewer node, then aggregate findings in a `summarise` node.

## Exercise 6 — Plain-code comparison
Implement the change-approval workflow without LangGraph (a state machine + JSON persistence). Compare lines of code,
testability and features (time travel, interrupts). Write a recommendation.

# References

Last verified 2026-12-06.

| Resource | URL |
|---|---|
| LangChain.js docs | https://js.langchain.com/docs/introduction/ |
| LangChain v1 overview (JS) | https://docs.langchain.com/oss/javascript/langchain/overview |
| LangGraph.js docs | https://docs.langchain.com/oss/javascript/langgraph/overview |
| LangGraph interrupts | https://docs.langchain.com/oss/javascript/langgraph/interrupts |
| LangGraph persistence | https://docs.langchain.com/oss/javascript/langgraph/persistence |
| @langchain/anthropic | https://www.npmjs.com/package/@langchain/anthropic |
| LangGraph.js repository | https://github.com/langchain-ai/langgraphjs |
| LangChain.js repository | https://github.com/langchain-ai/langchainjs |
