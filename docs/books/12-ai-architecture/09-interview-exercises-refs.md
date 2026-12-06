# Interview Questions and Answers

**1. When is a multi-agent architecture justified?**
When you need context isolation, specialisation, parallelism, least-privilege separation or independent
verification, and you can measure the improvement over a single agent. Otherwise its cost and complexity aren't worth it.

**2. Compare pipeline, parallel, supervisor, debate and blackboard.**
Pipeline: staged hand-offs, simple, slow, propagates errors. Parallel: fast, independent views, needs aggregation.
Supervisor: routes to the relevant experts, cheaper, at risk of routing errors. Debate: a critic raises precision for
extra cost. Blackboard: flexible shared-state collaboration, hardest to bound.

**3. How do you design shared state between agents?**
Typed schemas for artefacts and decisions; reducers for concurrent writes; provenance; private scratch space per
agent; checkpoints. Pass agents briefs built from state, not the whole state.

**4. How do you stop agents from looping forever?**
Iteration counters in state, max-iteration routing, repeated-output detection, recursion limits, and escalation to
humans when budgets are exhausted.

**5. Where do you put human approval gates?**
After planning/architecture (cheap to correct), before external side effects, before merging generated code, and on
low confidence or disagreement.

**6. How do you evaluate a multi-agent system?**
Per agent, for coordination (routing, hand-offs, termination) and end to end (task success, cost, latency,
interventions), using repeated runs and traces.

**7. What new security risks appear with multiple agents?**
Injection propagating between agents, privilege confusion, and data leaking across boundaries. Treat inter-agent
messages as untrusted data, use least privilege per agent, validate with schemas, and audit.

**8. Why use typed artefacts instead of passing conversation transcripts?**
They're smaller, validated, unambiguous, testable and persistent, and they decouple agents so each can be swapped or re-run independently.

# Exercises and Solutions

## Exercise 1 — Measure the split
Take a task you solve with one agent. Split it into two specialists plus an aggregator, and compare success, tokens
and latency over 10 runs. Write down which of the five reasons justified the split, or why it didn't.

## Exercise 2 — Routing evaluation
Label 30 inputs with the specialists they need. Measure the supervisor's routing precision and recall, and add a
fallback ("run all") when confidence is low.

## Exercise 3 — Conflict detection
In capstone C3, make frontend and backend both try to write `shared/types.ts`. Implement a reducer that detects the
conflict and routes to the architect to resolve it.

## Exercise 4 — Critic diversity
Run project 15's debate with the critic on a different model than the proposers (live). Does precision change? Does
recall suffer?

## Exercise 5 — Failure drill
Inject a wrong requirement into the planner's output and watch how far it propagates in C3. Add a validation that
catches it at the architecture gate.

# References

Last verified 2026-12-06.

| Resource | URL |
|---|---|
| Anthropic — How we built our multi-agent research system | https://www.anthropic.com/engineering/multi-agent-research-system |
| Anthropic — Building effective agents | https://www.anthropic.com/engineering/building-effective-agents |
| LangGraph.js overview | https://docs.langchain.com/oss/javascript/langgraph/overview |
| LangGraph interrupts (human-in-the-loop) | https://docs.langchain.com/oss/javascript/langgraph/interrupts |
| Claude Code subagents | https://code.claude.com/docs/en/sub-agents |
| Claude Managed Agents overview | https://platform.claude.com/docs/en/managed-agents/overview |
| Du et al. (2023), Improving Factuality and Reasoning through Multiagent Debate | https://arxiv.org/abs/2305.14325 |
| Hong et al. (2023), MetaGPT: Meta Programming for a Multi-Agent Collaborative Framework | https://arxiv.org/abs/2308.00352 |
