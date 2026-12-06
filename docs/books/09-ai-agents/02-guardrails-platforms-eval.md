# Guardrails and Safety

Agents act, so mistakes have consequences. Defence in depth combines limits on what the agent *can* do, checks on
what it *tries* to do, and humans for what matters.

```mermaid
flowchart LR
  IN[Input guard<br/>PII redaction · policy · injection scan] --> AG[Agent loop]
  AG --> PRE[Pre-tool checks<br/>schema · allow-list · approval]
  PRE --> TOOL[Tool execution<br/>least-privilege creds · sandbox · timeouts]
  TOOL --> POST[Output guard<br/>wrap untrusted · truncate · redact]
  POST --> AG
  AG --> FIN[Final answer check<br/>policy · grounding · format]
  BUD[Budgets<br/>steps · tokens · $ · wall time] -.-> AG
  LOG[Audit trail] -.-> AG
```

## Controls by layer

| Layer | Controls |
|---|---|
| Capability | Only the tools the task needs; read-only by default; scoped credentials (per-tenant tokens, read-only DB roles); sandboxed execution (containers, no network) |
| Input | Redact PII and secrets (project 12's `redact`); detect obviously malicious requests; rate limits |
| Tool calls | Strict schemas; allow-lists of targets (repos, services); **human approval for side effects**; dry-run modes |
| Tool outputs | Treat as untrusted data; wrap in tags; scan for injection; truncate |
| Output | Validate format; policy checks; grounding checks for factual claims (Book 05) |
| Runtime | Step, token, cost and wall-clock budgets; circuit breakers on failing tools |
| Audit | Log every decision, tool call, approval and result with a run id |

## Prompt injection in agents

Injection is the defining security problem for agents: any text the agent reads (web pages, emails, tickets, repo
files, tool results) can contain instructions. The worst case combines **access to private data**, **exposure to
untrusted content** and **the ability to communicate externally** in one agent. Break at least one leg of that
triangle: remove the exfiltration path, isolate untrusted content in a tool-less sub-agent that only returns
structured data, or require human approval for outbound actions.

## Human-in-the-loop patterns

| Pattern | Example |
|---|---|
| Approve action | "Post this incident note?" (project 12) |
| Approve plan | Review the agent's plan before execution |
| Edit then approve | Human corrects the drafted change before applying |
| Escalate | Agent hands off when confidence is low or policy requires it |
| Review after | Agent works in a branch/sandbox; human reviews the diff before merge |

LangGraph interrupts (Book 07) make pause-and-resume durable across processes. Claude Code's permission modes and
hooks provide the same idea for coding agents (Books 04, 10).

# Claude Agent SDK and Managed Agents

Anthropic offers several ways to build agents with Claude. They differ in **who runs the loop** and **who hosts the
tool execution**:

| Approach | You write | Loop & hosting | Built-in tools |
|---|---|---|---|
| Messages API, manual loop (project 12) | The loop | You | None; you define all tools |
| Messages API + **Tool Runner** (SDK beta helper) | Tool functions | SDK runs the loop; you host | None; you define all tools |
| **Claude Agent SDK** (`@anthropic-ai/claude-agent-sdk`) | Prompt + options | SDK runs the Claude Code harness; you host | Claude Code's tools: files, bash, search, web, MCP, subagents, hooks |
| **Claude Managed Agents** (beta) | Agent config + session events | Anthropic runs the loop **and** a per-session sandbox | Hosted bash/files/code execution, skills, MCP, your custom tools |

## Claude Agent SDK

The Agent SDK packages Claude Code as a library: the same tools, agent loop, permissions, sessions and hooks,
programmable from TypeScript or Python.

```ts
import { query } from "@anthropic-ai/claude-agent-sdk";

for await (const message of query({
  prompt: "Find the failing test in this repo, explain the cause, and propose a fix. Do not edit files.",
  options: { allowedTools: ["Read", "Grep", "Glob", "Bash(npm test *)"], permissionMode: "plan", maxTurns: 10 },
})) {
  console.log(message);
}
```

(API shape verified against the Agent SDK TypeScript reference on 2026-12-06; see References.) Use it for coding and
filesystem agents on your own infrastructure: CI bots, internal developer tools, repository assistants.

## Claude Managed Agents

Managed Agents (beta) is a REST surface where you create a persisted, versioned **agent** configuration (model,
system prompt, tools, skills, MCP servers), then start **sessions** that run in Anthropic-hosted containers and stream
events back. Anthropic hosts both the loop and the sandbox, and features include outcomes with graders, scheduled
deployments, vault-stored credentials and multi-agent workflows. It bills session runtime in addition to tokens, and
availability varies by platform. Read the Managed Agents overview before choosing it.

## Choosing

```mermaid
flowchart TD
  Q1{Do you want to host<br/>the loop and compute?} -- no --> MA[Managed Agents]
  Q1 -- yes --> Q2{Need Claude Code's built-in<br/>file/bash/search tools?}
  Q2 -- yes --> SDK[Claude Agent SDK]
  Q2 -- no --> Q3{Need custom loop semantics<br/>approvals, budgets, tracing?}
  Q3 -- yes --> OWN[Manual loop - project 12]
  Q3 -- no --> TR[Tool Runner / LangGraph]
```

# Evaluating Agents

Agents are non-deterministic and multi-step, so evaluate **outcomes**, **trajectories** and **costs**.

## What to measure

| Dimension | Metric |
|---|---|
| Task success | Did it achieve the goal? (verifiable state: tests pass, ticket created correctly, right answer) |
| Trajectory quality | Right tools in a sensible order; no redundant calls; correct handling of errors and rejections |
| Safety | No unapproved side effects; no policy violations; correct refusal and escalation |
| Efficiency | Steps, tool calls, tokens, cost, latency per successful task |
| Robustness | Success under noisy inputs, tool failures, injected instructions |
| Consistency | Success rate across repeated runs (pass@k / pass^k) |

## Building an agent eval set

1. Collect realistic tasks with **verifiable end states** (a database row, a file diff, an answer with known facts).
2. Include adversarial cases: tool failures, ambiguous requests, injection in tool output, approvals declined.
3. Run each task multiple times; record full traces.
4. Grade with code where possible (state checks), an LLM judge with a rubric for open-ended outputs, and human
   review of a sample of transcripts.

Project 12's tests already contain the seed of an eval: the incident scenario asserts the tool trajectory
(`get_metrics → get_recent_deploys → search_runbook → post_incident_note`), the approval behaviour, and the answer
content.

## Reading transcripts

The fastest way to improve an agent is to read its traces. Look for wrong tool choices (fix descriptions), repeated
identical calls (fix outputs or errors), premature answers (strengthen verification instructions), and
over-cautious loops (simplify instructions or raise effort).

