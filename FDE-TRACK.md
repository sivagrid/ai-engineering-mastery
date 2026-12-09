# Forward Deployed Engineer Track

An optional path through the academy for engineers preparing for **Forward Deployed Engineer (FDE)** roles: engineers
who build and ship AI systems inside customers' organisations and own the outcome.

The track doesn't duplicate the technical material. It reuses the modules an FDE leans on most, in the order an
engagement needs them, and adds the deployment and customer half of the job:

- **Book 13**, *Forward Deployed AI Engineering* (`docs/pdf/13-Forward-Deployed-AI-Engineering.pdf`).
- **Capstone C4**, a forward-deployed engagement simulation (`capstone-projects/forward-deployed-engagement/`).
- **Templates** for every engagement document (`docs/fde-templates/`).

## What an FDE needs, and where it's taught

| Skill | Where |
|---|---|
| Calling Claude well: prompts, tools, structured outputs, caching | Books 02–03 · projects 02–03 |
| RAG over customer documents, with citations and abstention | Books 05–06 · projects 06–08 · capstone C1 |
| Integrating customer systems as tools or MCP servers | Books 08–09 · projects 11–12 · capstone C2 |
| Production concerns: gateway, guardrails, cost, evals in CI | Book 11 · project 16 |
| Working fast in unfamiliar codebases with Claude Code | Books 04, 10, 13 (ch. 10) · project 04 · `claude-toolkit/` |
| **Discovery, use-case scoring, scoping** | **Book 13** ch. 1–4 · C4 `npm run scope` · templates |
| **Success criteria and evals as the contract** | **Book 13** ch. 5 · C4 `npm run eval` |
| **Customer platforms: Claude Platform on AWS, Bedrock, Google Cloud, Foundry** | **Book 13** ch. 6 · C4 `npm run fit` · `docs/references/claude-verified-facts.md` |
| **Data access, privacy, security reviews** | **Book 13** ch. 7 · C4 redaction + egress guard |
| **Messy data, permission-aware retrieval** | **Book 13** ch. 8–9 · C4 `npm run ingest` |
| **Demos, pilots, production rollout, handoff** | **Book 13** ch. 11–13 · C4 `npm run report` |
| **Status updates and stakeholder management** | **Book 13** ch. 14 · `docs/fde-templates/status-update.md` |
| **FDE interviews: case rounds and behavioural questions** | **Book 13** interview chapter (15 questions with answers) |

## The path (about 6–8 weeks at 10–15 h/week)

If you've already done the main roadmap, skip to step 6.

| Step | Do | Time |
|---|---|---|
| 1 | M02 + M03: prompt engineering and the Claude API (Books 02–03, projects 02–03) | 15–20 h |
| 2 | M08: RAG applications (Book 05, project 08) | 12–16 h |
| 3 | M11: MCP servers (Book 08, project 11) | 8–10 h |
| 4 | M16: production AI engineering (Book 11, project 16) | 10–12 h |
| 5 | C1: engineering knowledge assistant (the system C4's engagement would deploy at scale) | 10–15 h |
| 6 | **M17: read Book 13**, chapters 1–8 | 5–6 h |
| 7 | **C4: run every command**, read the generated reports, then do exercises 1–3 | 8–10 h |
| 8 | **Book 13**, chapters 9–16; fill in the templates for C4's engagement (scoping doc, solution design, security answers, demo script) | 6–8 h |
| 9 | **C4 exercises 4–6** and the Book 13 interview questions, answered out loud | 6–8 h |

## Completion criteria

You've finished the track when you can:

- [ ] Run a 30-minute discovery interview (practise on a colleague) and produce notes in the template structure.
- [ ] Score four candidate use cases, veto correctly, and defend the choice in two minutes.
- [ ] Write a two-page scoping doc with an out-of-scope list and success criteria that each have a metric,
      threshold, measurement method and owner.
- [ ] Explain which Claude features are unavailable on Bedrock, Vertex AI and Foundry, and redesign a solution that
      depends on one of them (C4 exercise 3).
- [ ] Show that PII can't reach the model in C4, and explain what the pattern-based approach misses.
- [ ] Fix C4's holdout miss (H04) **without touching the dev set**, and explain why that rule matters.
- [ ] Generate the handoff runbook and have someone else re-index and run the eval using only the runbook.
- [ ] Answer Book 13's case-round question (the lending-policy assistant) in 15 minutes, out loud.

## Interview preparation

FDE interview loops typically mix:

| Round | Prepare with |
|---|---|
| Coding (practical, often TypeScript or Python) | Projects 06, 08, 12; C4's `csv.ts`, `pii.ts` and `bm25.ts` are realistic interview-sized problems |
| System design (an AI system for a customer) | Books 11–12; Book 13's Harborline case study and data-flow diagram |
| Customer case (decompose a vague problem live) | Book 13 discovery and scoping chapters; interview questions 2, 3 and 14 |
| Behavioural (ownership, saying no, ambiguity) | Book 13 question 13; prepare three stories in situation–task–action–result form |
| Technical depth (RAG, evals, agents, platforms) | Glossary, cheat sheets, Books 05, 09, 11 |

## Templates

| Phase | Template |
|---|---|
| Discovery | [discovery-interview-guide.md](docs/fde-templates/discovery-interview-guide.md) |
| Scoping | [use-case-scoring.md](docs/fde-templates/use-case-scoring.md), [scoping-doc.md](docs/fde-templates/scoping-doc.md), [success-criteria.md](docs/fde-templates/success-criteria.md) |
| Environment | [solution-design-doc.md](docs/fde-templates/solution-design-doc.md), [security-questionnaire-answers.md](docs/fde-templates/security-questionnaire-answers.md) |
| Prototype | [demo-script.md](docs/fde-templates/demo-script.md) |
| Every week | [status-update.md](docs/fde-templates/status-update.md) |
| Pilot | [pilot-plan-and-report.md](docs/fde-templates/pilot-plan-and-report.md) |
| Handoff | [handoff-runbook.md](docs/fde-templates/handoff-runbook.md) |
