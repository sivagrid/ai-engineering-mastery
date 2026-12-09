# The Forward Deployed Engineer

A **Forward Deployed Engineer (FDE)** builds AI systems *with and inside* a customer's organisation. The title comes
from companies that embed engineers with customers instead of shipping a product and waiting for tickets. AI labs and
AI-native software companies now hire FDEs because LLM projects fail far more often in deployment than in the demo:
on unclear goals, data that isn't ready, missing evals, security reviews, and integration with systems nobody on the
customer side fully understands.

This book is the **deployment half** of the academy. Books 01–12 teach you to build RAG systems, agents, MCP servers
and production gateways. This book teaches you to make them land at a customer: find the right problem, agree what
"good" means, build inside someone else's constraints, prove value in a pilot, and leave behind something their team
can own.

## What the job actually is

| Activity | Share of a typical week | Notes |
|---|---|---|
| Building: prototypes, integrations, evals, fixes | 40–60% | Real code, often in the customer's repo and cloud |
| Discovery and scoping with customer teams | 10–20% | Heavier at the start of an engagement |
| Reviews: security, architecture, data, legal | 5–15% | Spiky; can block everything for weeks |
| Demos, status updates, enablement | 10–15% | The part engineers underestimate |
| Feeding product: bugs, feature gaps, patterns | 5–10% | You are the product team's best source of field truth |

An FDE is not:

- **A solutions engineer who only demos.** You ship production code and own outcomes.
- **A consultant who writes slides.** Deliverables are working systems, evals and runbooks.
- **A support engineer.** You prevent tickets by designing the deployment well, but you are not the queue.
- **A product engineer at a distance.** Your "users" are in the room, with deadlines, politics and legacy systems.

## The skills that matter

```mermaid
mindmap
  root((FDE))
    Engineering
      Full-stack TypeScript or Python
      RAG, agents, tool use
      Evals and observability
      Cloud and networking basics
    Customer
      Discovery interviews
      Scoping and trade-offs
      Expectation management
      Writing for executives
    Judgement
      Is an LLM the right tool?
      What to build first
      When to say no
      When to escalate
```

The rarest combination is **strong engineering plus clear judgement under ambiguity**. Customers rarely arrive with a
well-posed problem. "We want to use AI for support" is a direction, not a requirement. Your value is converting that
into a scoped, measurable, deliverable system, and being honest when the answer is "not this, but that".

## Principles that hold across engagements

1. **Outcome over output.** The goal is a measurable change in the customer's business (handle time, accuracy,
   throughput), not a feature list.
2. **Evals before features.** Agree how success is measured before building. An engagement without an eval set ends
   in an argument about anecdotes.
3. **Build inside their constraints.** The customer's cloud, identity, data rules and change process are requirements,
   not obstacles to route around.
4. **Narrow first, then widen.** One use case, one team, one data source, done well, beats five half-working pilots.
5. **Make it ownable.** Every decision should leave the customer more capable of running the system without you.
6. **Write things down.** Discovery notes, decisions, risks and results in short documents. Memory and goodwill
   don't survive a reorganisation.
7. **Escalate early.** Blockers (data access, security sign-off, missing stakeholders) get worse with time.

# The Engagement Lifecycle

Engagements differ in size, but most follow the same arc. Knowing the arc tells you which questions matter *now*.

```mermaid
flowchart LR
  D[Discovery<br/>1–2 weeks] --> S[Scoping &<br/>success criteria]
  S --> E[Environment &<br/>access setup]
  E --> P[Prototype<br/>2–4 weeks]
  P --> V[Eval against<br/>criteria]
  V -->|criteria met| PI[Pilot with<br/>real users]
  V -->|gaps| P
  PI --> R[Production<br/>rollout]
  R --> H[Handoff &<br/>enablement]
  H --> X[Expansion:<br/>next use case]
```

| Phase | Key question | Main artefact | Exit criterion |
|---|---|---|---|
| Discovery | What problem is worth solving? | Discovery notes, use-case shortlist | Sponsor agrees on one use case |
| Scoping | What exactly will we build, and how will we know it works? | Scoping doc, success criteria | Signed-off scope and metrics |
| Environment | Where will it run and what can it touch? | Solution design, access checklist | Dev access to data and model endpoint |
| Prototype | Can it work on their data? | Working prototype, first eval run | Eval trend shows the target is reachable |
| Pilot | Does it work for real users in real workflows? | Pilot report | Criteria met with real traffic |
| Production | Can it run safely at scale? | Deployment plan, runbook, monitoring | Go-live approval |
| Handoff | Can they own it? | Handoff runbook, training | Customer team operates it alone |

Two rules about the arc:

- **Phases overlap.** Start the security review and access requests during discovery: they are the longest lead-time
  items in almost every enterprise engagement.
- **Each phase ends with a written decision.** "We agreed to build X, measured by Y, for team Z" in a short document,
  shared with the sponsor. That document is what you point at when scope starts to drift.

## Roles on the customer side

| Role | What they care about | What you need from them |
|---|---|---|
| Executive sponsor | Business outcome, cost, risk, visibility | Priority, unblocking, decisions |
| Product or business owner | Workflow fit, adoption | Requirements, acceptance, pilot users |
| Subject-matter experts (SMEs) | Correctness in their domain | Golden-set answers, failure review |
| Platform or IT team | Security, operability, cost | Environments, access, deployment path |
| Security and compliance | Data handling, vendor risk | Review sign-off |
| End users | Speed, trust, less toil | Feedback, real usage |

Map these people in week one. An engagement with no named SME or no platform contact will stall in week four.

# Discovery

Discovery finds the problem worth solving. It is interviewing, observing and reading, not building. Done well, it
saves months; skipped, it produces a technically impressive system nobody uses.

## Discovery interviews

Run 30–45 minute interviews with each role. Ask about **work**, not about AI:

- "Walk me through the last time you handled one of these, step by step."
- "Where does the time go? Which step do you dread?"
- "What information do you look up, and where?"
- "How do you know you got it right? What happens when you get it wrong?"
- "How many of these happen per day or week? How long does each take?"
- "What have you tried before? Why didn't it stick?"
- "If this were solved, what would you do with the time?"

Avoid leading questions ("Would an AI assistant help?"); everyone says yes. Ask for **artefacts**: real tickets,
documents, forms, transcripts, with sensitive data removed or under an agreed data-handling process. Ten real examples
teach you more than an hour of description.

## Observe the workflow

Shadow a user for an hour if you can. You will see the workarounds nobody mentions: the spreadsheet that holds the real
rules, the senior colleague everybody messages, the three systems copied between by hand. Those workarounds are often
where the value is.

## What to capture

Keep discovery notes in one shared document per engagement, with a consistent structure:

| Section | Contents |
|---|---|
| Context | Business unit, team size, systems, current process |
| Pain points | Quoted, with frequency and cost where known |
| Data | Sources, owners, formats, quality, sensitivity, access path |
| Constraints | Cloud, residency, security, change process, timelines |
| Candidate use cases | One line each, with who benefits |
| Stakeholders | Names, roles, what each cares about |
| Open questions | Each with an owner and a date |

The `docs/fde-templates/discovery-interview-guide.md` template has this structure ready to copy.

## Red flags in discovery

- **No measurable baseline.** Nobody knows how long the task takes or how often it goes wrong. Measure it before you
  promise improvement.
- **"Use AI" mandate with no owner.** A sponsor wants an AI project but no team owns the workflow. Find the owner or
  stop.
- **The data doesn't exist.** The answers live in people's heads or in systems you can't access.
- **Zero error tolerance with no human in the loop.** Legal advice, medical dosing, payments. LLMs can help here,
  but only with review steps, and the customer must accept that design.
- **The problem is a missing integration, not intelligence.** If a deterministic rule or a search box solves it, say
  so. You keep credibility by recommending the simplest thing that works.

# Use-Case Selection and Scoping

Discovery produces a list of candidates. Scoping picks one and defines it precisely enough to build and measure.

## Scoring candidates

Score each candidate from 1 to 5 on five axes:

| Axis | 5 means | 1 means |
|---|---|---|
| Value | Large, measurable time or revenue impact | Nice to have |
| Feasibility | Data available, task suits LLMs (language, retrieval, judgement within documents) | Needs data or reasoning that doesn't exist |
| Verifiability | Outputs can be checked against ground truth or by an SME quickly | Quality is subjective or only visible months later |
| Error tolerance | A human reviews outputs, or mistakes are cheap to catch | Errors are costly and hard to detect |
| Time to value | A prototype on real data is possible in 2–4 weeks | Months of integration first |

Rank by the sum, but **veto** any candidate scoring 1 on feasibility or verifiability: you can't build it, or you can't
prove you built it. Capstone C4's scorer (`src/discovery/scoring.ts`) implements exactly this rubric.

### Worked example

A logistics company's support organisation proposed four use cases:

| Candidate | Value | Feasibility | Verifiability | Error tolerance | Time to value | Total | Decision |
|---|---|---|---|---|---|---|---|
| Agent copilot: answer policy questions with citations | 4 | 5 | 5 | 4 | 5 | 23 | **Build first** |
| Auto-classify and route inbound tickets | 4 | 4 | 5 | 4 | 4 | 21 | Next |
| Fully automated email replies to customers | 5 | 3 | 3 | 1 | 3 | 15 | Not yet: needs copilot trust first |
| Predict shipment delays from free-text notes | 3 | 1 | 2 | 3 | 2 | 11 | Veto: no labelled outcome data |

The copilot wins not because it is the most exciting, but because it is buildable on existing documents, easy to
verify against policy text, and keeps a human in the loop. Success there earns trust for the automated-reply project.

## Writing the scoping document

A scoping document fits on two pages. If it doesn't, the scope is too big.

1. **Problem statement** in the customer's words, with the baseline numbers.
2. **Users and workflow:** who uses it, where in their day, and in which tool.
3. **In scope / out of scope:** explicit lists. "Out of scope" prevents more arguments than anything else you write.
4. **Data sources:** each with owner, format, volume, sensitivity and access path.
5. **Success criteria:** metrics, thresholds and how they're measured (next chapter).
6. **Constraints:** platform, residency, security, integration points, timeline.
7. **Risks and assumptions:** each with an owner and mitigation.
8. **Milestones:** prototype, eval, pilot, go/no-go dates.
9. **Decision log:** who agreed, and when.

## Saying no (and what to say instead)

Customers will ask for things that won't work, such as "100% accurate", "replace the whole team" or "learn from
everything we have". Don't refuse; **reframe**:

- "100% accurate" → "Accurate on 9 out of 10 questions, abstains on what it doesn't know, and every answer cites its
  source so an agent can check in seconds."
- "Replace the team" → "Handle the 60% of questions that are policy lookups, so the team spends time on the complex
  cases."
- "Learn from everything" → "Start with the 40 policy documents that answer most questions; add sources once the eval
  shows where the gaps are."

Reframing keeps the ambition while making it measurable.
