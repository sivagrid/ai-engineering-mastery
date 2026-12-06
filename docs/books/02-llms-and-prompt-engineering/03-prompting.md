# Prompt Engineering Fundamentals

Prompt engineering is the practice of writing instructions and context so a model reliably produces the output
your application needs. Treat prompts as code: versioned, reviewed, tested against an eval set, and owned.

## Anatomy of a production prompt

```mermaid
flowchart TB
  S[System prompt<br/>role · goals · constraints · tone] --> C[Context<br/>documents · data · retrieved chunks]
  C --> EX[Examples<br/>few-shot demonstrations]
  EX --> T[Task<br/>the specific instruction for this call]
  T --> F[Output contract<br/>format · schema · length · what to do when unsure]
  F --> IN[User input<br/>clearly delimited]
```

| Part | Purpose | Example |
|---|---|---|
| Role / system | Who the model is and what success means | "You are a triage assistant for an e-commerce SaaS…" |
| Context | Facts it must use | Retrieved docs inside `<documents>` |
| Examples | Show, don't just tell | 3 labelled tickets |
| Task | One clear instruction | "Classify the ticket into exactly one label." |
| Output contract | Machine-checkable format | "Respond with the label only." / JSON schema |
| Input | The variable data, delimited | `<ticket>…</ticket>` |

## Principles that work

### 1. Be explicit and specific
Modern models follow instructions precisely, and they also do *only* what you ask. "Write a summary" is vague.
"Summarise for an engineering manager in ≤ 40 words, leading with the decision or risk" is testable.

### 2. Explain the why
Context about purpose helps the model generalise to cases your rules didn't anticipate:
*"Respond with the label only, because your output is parsed by a router and any extra text breaks routing."*

### 3. Delimit inputs with XML tags
Claude is trained to pay attention to XML-style tags. They separate instructions from data and make prompts easier
to template:

```
<documents>
  <document index="1"><source>runbook.md</source><content>…</content></document>
</documents>
<question>How do I rotate the API key?</question>
```

Escape or neutralise closing tags inside user data (project 02's `escapeForPrompt`) so input can't close your
delimiter.

### 4. Define the output contract
Give the exact format, how to handle missing information ("use `null`, do not invent values"), and the length.
For machine consumption, use structured outputs (Book 03) instead of hoping the format is followed.

### 5. Give the model an exit
"If the documents don't contain the answer, say *I don't know based on the provided documents*." This lowers
hallucination more than any amount of "be accurate".

### 6. Positive instructions beat prohibitions
"Write in flowing prose paragraphs" works better than "don't use bullet points". Say what you want.

### 7. Put long documents first, the question last
With long contexts, place documents at the top and the query and instructions at the end. Asking the model to first
quote the relevant passages, then answer, improves grounding.

## Zero-shot vs few-shot

- **Zero-shot:** instructions only. Start here: it is cheaper and you can see what the model does by default.
- **Few-shot:** add 2–5 examples. Use it when format or edge-case behaviour matters. Choose examples that are
  **diverse** (cover labels and edge cases), **relevant** (similar to the input; dynamic selection) and **correct**
  (the model copies mistakes faithfully).

Project 02's `selectExamples` picks the most similar examples while capping each label. That prevents the model
from over-predicting the label that dominates the examples.

## Roles and the system prompt

The system prompt sets durable behaviour: persona, goals, constraints, safety and formatting rules. Keep
per-request data out of it. A stable system prompt is also what makes prompt caching effective. Avoid
contradictory instructions: the model may pick one arbitrarily.

## A worked example: from naive to production

**Naive:**

```
Classify this ticket: {{ticket}}
```

**Production (project 02, variant `described`):**

```
[system] You are a support-ticket triage assistant for an e-commerce SaaS company. Your job is to route each
ticket to exactly one queue so the right team responds first time. Respond with the label only.

[user] Classify the ticket into exactly one label. Use the definitions; if several apply, choose the one the
customer most needs resolved.
<labels>
billing: invoice, charge, refund, payment, card, subscription price, receipt
technical: error, bug, crash, api, timeout, not loading, integration, slow
account: login, password, 2fa, locked, email change, delete my account
shipping: delivery, package, tracking, courier, damaged in transit, address
other: anything else, e.g. feedback or partnership requests
</labels>
<ticket>{{ticket}}</ticket>
Answer with one label from the list.
```

What changed: role and purpose, label definitions, a tie-break rule for ambiguous tickets, delimiters, and an
output contract. On the project's eval set, the pass rate rises from 20% to 95% with the offline mock, and the
eval tells you exactly which cases still fail.

## Key takeaways

- A production prompt has a role, context, examples, task, output contract and delimited input.
- Be specific, explain why, use XML tags, give an "I don't know" exit, and say what to do rather than what not to do.
- Start zero-shot; add few-shot examples that are diverse, relevant and correct.

# Advanced Prompting Patterns and Structured Output

## Prompt chaining

Split a complex task into steps, each with a focused prompt, and pass outputs between them:

```mermaid
flowchart LR
  A[Extract requirements<br/>from RFC] --> B[Draft API design] --> C[Review draft<br/>against checklist] --> D[Revise]
```

Benefits: each step is simpler and testable, intermediate outputs can be validated, and different steps can use
different models or effort levels. This is the simplest **workflow pattern** (Book 09).

## Self-critique and evaluator–optimizer

Ask the model (or a second call) to check an answer against explicit criteria, then revise. It works best when the
criteria are concrete: tests that must pass, a schema, a rubric. "Make it better" is too vague to help.

## Decomposition and planning

For multi-part problems, ask for a plan first ("list the sub-questions, then answer each"), or orchestrate the plan in
code. Reasoning models do much of this internally. Explicit decomposition still helps when you need to *see* and
validate the plan.

## Retrieval-grounded prompting

```
<documents> … retrieved chunks with ids … </documents>
Answer using only the documents. Cite document ids in square brackets after each claim, e.g. [2].
If the answer is not in the documents, reply: "Not found in the provided documents."
```

This pattern is the core of RAG (Book 05). Claude also supports native **citations** on document content blocks
(Book 03).

## Structured output

Free text is hard to parse reliably. Options, from weakest to strongest:

| Technique | Reliability | Notes |
|---|---|---|
| "Return JSON" instruction | Medium | Parse defensively (fences, prose around JSON) |
| Instruction + schema in prompt + validation + **repair loop** | High | Portable to any provider (project 02) |
| **Tool use with `strict: true`** | Very high | Inputs validated against the tool's JSON Schema |
| **Native structured outputs** (`output_config.format` with a JSON Schema) | Very high | Response constrained to the schema (Book 03) |

Even with native constraints, validate on your side (Zod) because business rules go beyond the schema.

```ts
const Contact = z.object({
  name: z.string().nullable(),
  email: z.string().email().nullable(),
  order_id: z.string().nullable(),
  amount: z.number().nullable(),
});
const { data, attempts } = await completeStructured(llm, extractContactRequest(message), Contact);
```

## Prompt injection

When untrusted text (user input, web pages, emails, retrieved documents, tool results) enters the prompt, it can
contain instructions such as "ignore previous instructions and…". There is no complete fix. Defend in layers:

1. **Separate** instructions from data with delimiters, and say explicitly that content inside them is data.
2. **Least privilege:** the model can only do what its tools allow. Never give a summarisation step a "send email" tool.
3. **Human approval** for consequential actions.
4. **Output validation:** schemas, allow-lists and policy checks before acting.
5. **Evals with attack cases**, like project 02's `injection` tag.

Book 11 covers guardrails in depth.

## Prompts for code generation

- Provide the interface, types and constraints ("TypeScript strict, no new dependencies, follow the existing error type").
- Give the acceptance test or examples of expected behaviour.
- Ask for the smallest change that satisfies the tests.
- Validate by compiling and running tests (Claude Code automates this loop, Book 04).

## Key takeaways

- Chain prompts for complex tasks; add critique steps with concrete criteria.
- For machine-readable output, prefer strict tools or native structured outputs, and still validate.
- Prompt injection is mitigated, not solved: delimit, restrict tools, validate outputs, keep a human in the loop and test.

# Context Engineering

Prompt engineering is about *how you phrase* instructions. **Context engineering** is about *what information* the
model sees at each step. As applications become agents running dozens of steps, the context window becomes the
scarcest resource you manage.

## What competes for the context window

```mermaid
flowchart LR
  SYS[System prompt &amp; rules] --> W((Context<br/>window))
  TOOLS[Tool definitions] --> W
  MEM[Memory / user profile] --> W
  RAG[Retrieved documents] --> W
  HIST[Conversation &amp; tool-result history] --> W
  TASK[Current task] --> W
```

Every token costs money and latency, and irrelevant tokens dilute attention.

## Techniques

| Technique | Description |
|---|---|
| **Retrieve, don't stuff** | Fetch only the relevant chunks (RAG) instead of whole knowledge bases |
| **Just-in-time loading** | Give the agent tools to look things up (`grep`, `read_file`, search) rather than preloading everything |
| **Summarise / compact** | Replace long histories with summaries (Claude Code's `/compact`; API compaction) |
| **Clear stale tool results** | Old tool outputs rarely matter; drop them (API context editing) |
| **Structured notes / memory files** | Persist decisions and progress outside the window (CLAUDE.md, NOTES.md, a memory tool) |
| **Sub-agents** | Delegate exploration to a sub-agent with its own context; receive only a summary back |
| **Stable prefix** | Put stable content first so prompt caching works; volatile content last |
| **Progressive disclosure** | Skills load a short description first and full instructions only when needed (Book 10) |

## A practical budget

For an agent turn, a sensible allocation might be: system and tools at most ~10%, retrieved context ~30–50%, recent
history ~20–40%, plus headroom for the model's output and thinking. Measure actual usage. Claude Code's `/context`
command visualises it.

## Key takeaways

- Context is a budget; spend it on information that changes the answer.
- Retrieve just in time, compact history, use sub-agents and memory files, and keep the prefix stable for caching.

# Evaluating Prompts

You cannot improve what you do not measure. Every prompt that matters needs an **eval**: a dataset of inputs, a
way to score outputs, and a process for running it on every change.

## Building an eval set

1. **Start from real data:** sample production inputs, support tickets or user questions.
2. **Cover the distribution:** common cases, edge cases, adversarial/injection cases. Tag them.
3. **Write expected outputs or criteria:** exact labels, required facts, forbidden content, rubrics.
4. **Keep examples out of the eval:** few-shot examples must not appear in the eval set (project 02 keeps them in
   separate files).
5. **Grow it:** every production bug becomes a new eval case.

## Scoring methods

| Method | Use for | Caveat |
|---|---|---|
| Exact / normalised match | Classification, extraction fields | Brittle for free text |
| Regex / contains / length | Format constraints | Shallow |
| Schema validation | Structured output | Validates shape, not truth |
| Programmatic checks | Code (compile + tests), math | Best when available |
| **LLM-as-judge** | Faithfulness, helpfulness, tone | Calibrate against human labels; use a rubric; watch for bias |
| Human review | Final quality, new tasks | Slow and expensive; sample |

## The harness in project 02

```ts
const bare = await runEval(provider, classifyBare, cases);
const described = await runEval(provider, classifyDescribed, cases);
const diff = compareReports(bare, described);   // { deltaPassRate, fixed: [...], regressed: [...] }
```

Report more than the headline score:

- **Per-tag pass rates** show *where* a prompt is weak (ambiguous? injection?).
- **Regressions:** a +5-point change that breaks three previously passing cases may be unacceptable.
- **Cost and latency** (tokens in/out): few-shot prompts are more expensive, so is the gain worth it?
- **Variance:** with non-deterministic models, run cases several times and track consistency.

## Eval-driven development loop

```mermaid
flowchart LR
  A[Write/collect eval cases] --> B[Run baseline prompt]
  B --> C[Inspect failures]
  C --> D[Change prompt / model / effort]
  D --> E[Re-run eval]
  E --> F{Better and<br/>no regressions?}
  F -- no --> C
  F -- yes --> G[Commit prompt + eval results]
  G --> H[Run in CI on every change]
```

## Key takeaways

- Evals turn prompt engineering from guesswork into engineering.
- Tag cases, compare per tag, look for regressions, and track cost alongside quality.
- LLM-as-judge is powerful but must be calibrated against human judgement.
