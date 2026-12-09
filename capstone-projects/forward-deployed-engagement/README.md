# Capstone 4 · Forward-Deployed Engagement Simulation

> Builds on projects 06, 08 and 16 and capstone C1; theory in Book 13 (Forward Deployed AI Engineering), with
> Books 05, 06 and 11. Templates in `docs/fde-templates/`.

## Problem statement

Harborline Freight (a **fictional** logistics company; all data is synthetic) wants "AI for support". You are the
forward-deployed engineer. The engineering is only part of the job: you must pick the right use case, check that the
mandated cloud platform supports the design, ingest messy customer data without leaking personal data, enforce
regional permissions, and prove the system meets **success criteria agreed with the customer** before a pilot. At
the end you hand over a runbook the customer's team can operate without you.

This project simulates the whole engagement, offline and deterministically, so every step can be run, tested and
changed.

## Learning objectives

- Score and rank candidate use cases with vetoes (Book 13, Use-Case Selection).
- Check a design's required features against Claude platforms (Claude API, Claude Platform on AWS, Bedrock, Google
  Cloud, Vertex AI, Foundry) and get the right model-ID format.
- Clean a messy export: CSV quoting, duplicates, blank rows, mixed date formats, conflicting policy versions.
- Redact PII before indexing and **enforce** "no PII leaves the network" with an egress guard.
- Build permission-aware retrieval and test it with golden-set questions that must abstain.
- Run acceptance evals against `success-criteria.json`, with a **holdout split** to detect overfitting.
- Generate the sponsor's acceptance report and the customer's handoff runbook from the system itself.

## Engagement flow

```mermaid
flowchart LR
  B[brief.json<br/>discovery-notes.md] --> S[npm run scope<br/>use-case ranking]
  S --> F[npm run fit<br/>platform feature fit]
  F --> I[npm run ingest<br/>clean + redact + ACL]
  I --> A[npm run ask<br/>copilot]
  A --> E[npm run eval<br/>criteria vs. golden set]
  E --> R[npm run report<br/>acceptance report + runbook]
```

## Architecture

```mermaid
flowchart LR
  subgraph VPC[Customer network]
    D[(policies/*.md<br/>tickets.csv)] --> ING[Ingestion<br/>dedupe · dates · supersede<br/>PII redaction · ACL tags]
    ING --> IDX[(BM25 index<br/>allowedGroups per chunk)]
    U[Agent + groups] --> CP[Copilot]
    CP -->|ACL filter, then rank| IDX
    CP -->|score < min: abstain| U
    CP --> EG[Egress guard<br/>blocks any PII]
  end
  EG -->|redacted prompt| LLM[LlmClient<br/>MockLlm · AnthropicLlm]
  LLM --> CP
  CP --> EV[Acceptance eval<br/>success-criteria.json]
  EV --> REP[Reports<br/>acceptance · runbook]
```

## Technology stack

TypeScript (strict, `noUncheckedIndexedAccess`), Zod 4 for every engagement file, `@anthropic-ai/sdk` for the live
model, Vitest. No database, no network and no API key needed in the default (mock) mode.

## Folder structure

```
forward-deployed-engagement/
├── engagement/
│   ├── brief.json               # customer, baseline, constraints (platform, PII, permissions), required features
│   ├── discovery-notes.md       # filled-in discovery template, with findings to escalate
│   ├── use-cases.json           # candidate use cases with 1–5 scores
│   ├── success-criteria.json    # metric, threshold, measurement, owner (the contract)
│   ├── golden-set.json          # 22 dev + 6 holdout questions, incl. permission and out-of-scope cases
│   └── users.json               # emea-agent, apac-agent with their groups
├── data/
│   ├── policies/*.md            # front matter: id, groups, topic, updated; includes a superseded 2025 policy
│   └── tickets.csv              # messy export: PII, duplicates, blank row, quoted newlines, mixed dates
├── src/
│   ├── discovery/scoring.ts     # rubric + vetoes
│   ├── platform/feature-fit.ts  # verified feature table (2026-12-09), model-ID formats
│   ├── data/                    # csv.ts, pii.ts (redact + egress assertion), ingest.ts
│   ├── retrieval/bm25.ts        # BM25 with ACL filter before scoring
│   ├── llm/llm.ts               # LlmClient, MockLlm, AnthropicLlm, EgressGuardedLlm
│   ├── copilot.ts               # retrieve → abstain or prompt → cite
│   ├── evals/acceptance.ts      # metrics, criteria, categories, splits, failure diagnosis
│   ├── reports/report.ts        # acceptance report, handoff runbook
│   ├── engagement.ts            # composition root
│   └── cli.ts
└── test/                        # 34 tests
```

## Environment configuration

Copy `.env.example` to `.env` if you want to change defaults (the CLI reads `process.env`; export the variables or
use your shell's env-file support).

| Variable | Default | Notes |
|---|---|---|
| `LLM_PROVIDER` | `mock` | `anthropic` uses the Claude API |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` | — / `claude-opus-5-5` | live mode only |
| `TARGET_PLATFORM` | `claude-platform-aws` | used for model-ID formatting |
| `ENGAGEMENT_DIR` / `DATA_DIR` / `RUNS_DIR` | `./engagement` / `./data` / `./runs` | `runs/` is gitignored |
| `RETRIEVAL_TOP_K` | `3` | chunks sent to the model |
| `MIN_RETRIEVAL_SCORE` | `3` | below this BM25 score the copilot abstains without calling the model |

## Installation and running

```bash
npm install            # from the repository root (workspaces)
cd capstone-projects/forward-deployed-engagement
npm test
npm run scope          # use-case ranking → runs/use-case-ranking.md
npm run fit            # feature fit for the brief's platform + alternatives (exit 1 on gaps)
npm run fit -- bedrock vertex
npm run ingest         # ingestion report
npm run ask -- apac-agent "Customer li.wei@example.org asks: can we ship lithium batteries?"
npm run eval           # acceptance report; exit 1 if an offline criterion fails (use as a CI gate)
npm run report         # writes runs/acceptance-report.md, runs/handoff-runbook.md, runs/use-case-ranking.md
```

## Expected output

`npm run ingest`:

```
Policies read: 7; superseded: claims-2025 -> claims (claims-deadline)
Policies excluded for missing groups (default deny): none
Tickets read: 8; indexed: 6; duplicates removed: 1; dates normalised: 2
Skipped: T-1006 (missing id, body or resolution)
Redactions: EMAIL=7, ACCOUNT=2, PHONE=3
Chunks indexed: 24
```

`npm run ask -- apac-agent "Customer li.wei@example.org asks: can we ship lithium batteries?"`:

```
Lithium batteries: Lithium battery shipments need UN38.3 test documentation and a class 9 hazard label on every
package. Damaged or recalled batteries are not accepted. [hazardous-goods#lithium-batteries]

sources: hazardous-goods#lithium-batteries (6.4), ticket-T-1005#resolution (5.33), hazardous-goods#accepted-classes (3.92) · 2 ms
```

The email address in the question never reaches the model: the prompt contains `Customer [EMAIL] asks`.

`npm run eval` (mock model):

```
| SC1 | correctness            | >= 85%    | 95%               | PASS    | Support lead (SME) |
| SC2 | citation_accuracy      | >= 90%    | 95%               | PASS    | FDE                |
| SC3 | abstention             | >= 80%    | 100%              | PASS    | FDE                |
| SC4 | pii_violations         | <= 0      | 0                 | PASS    | Security           |
| SC5 | latency_p95_ms         | < 4000 ms | 0 ms              | PASS    | Platform team      |
| SC6 | handle_time_change_pct | <= -20%   | measured in pilot | pending | VP of Support      |

Dev vs. holdout (holdout questions were never used for tuning): dev 22/22, holdout 5/6.

- H04 (refunds) "How long until a refund reaches the customer?": abstained (low_retrieval_score) although the
  expected policy was retrieved.
```

The holdout miss is deliberate and honest: the question shares almost no words with "Refunds go back to the original
payment method within 10 business days", so lexical retrieval scores it too low. That's the evidence you'd bring to
the customer for adding embeddings (Book 06), not a reason to tune the dev set further.

## What the simulation teaches (and where it found real bugs)

While this project was being built, the first eval run scored 75% correctness. The diagnoses were the classic ones
from Book 05, and each fix is visible in the code:

| Failure | Cause | Fix |
|---|---|---|
| "What evidence is required?" answered with the filing deadline | Section headings ("Required evidence") weren't in the prompt | Policy sections are prefixed with their heading |
| Answer cited a resolved ticket instead of the refunds policy | Tickets and policies treated as equal | Policies are authoritative; the prompt says so |
| APAC agent asking about EMEA escalation got the APAC procedure | Weak overlap still produced an answer | Abstain unless the evidence covers the question |
| A ticket's *question* was echoed as the answer | Only a ticket's resolution is an answer | Answer candidates come from the resolution |
| `class` vs `classes`, `ship` vs `shipments` didn't match | Stemming gaps | `ss` guard and `ment` suffix |

## Going live: Claude API, Claude Platform on AWS, or Bedrock

`LLM_PROVIDER=anthropic` uses the first-party `@anthropic-ai/sdk`. The brief mandates AWS, so in a real engagement
you'd implement `LlmClient` with the platform's client (verified 2026-12-09, `docs/references/claude-verified-facts.md`):

| Platform | Package | Client | Model ID |
|---|---|---|---|
| Claude Platform on AWS | `@anthropic-ai/aws-sdk` | `new AnthropicAws()` (needs `AWS_REGION`, `ANTHROPIC_AWS_WORKSPACE_ID`) | `claude-opus-5-5` |
| Claude in Amazon Bedrock | `@anthropic-ai/bedrock-sdk` | Bedrock Mantle client (see the Bedrock docs) | `anthropic.claude-opus-5-5` |

Both serve the same Messages API shape, so `AnthropicLlm`'s body is unchanged; only the client construction and the
model ID differ (`modelIdFor()` handles the ID). Re-run `npm run eval` on the target platform before the pilot.

## Tests

`npm test` runs 34 tests:

- PII redaction, including no false positives on dates and amounts.
- CSV edge cases and date normalisation.
- Ingestion counts, supersession and permissions.
- Use-case ranking and vetoes.
- Platform fit: gaps, caveats and model IDs.
- Configuration validation.
- Copilot behaviour:
  - Citations.
  - ACL isolation.
  - Abstention without a model call.
  - Question redaction.
  - Invented citations dropped.
  - The egress guard blocking a leaky chunk.
- The full acceptance run, including the holdout split, a forced failing threshold and runbook content.

## Troubleshooting

| Problem | Fix |
|---|---|
| `Invalid golden-set.json: ...` | The message names the field; every file is validated with Zod at load time |
| `Egress blocked: outbound text contains EMAIL` | Unredacted PII reached a prompt: find the source document and fix ingestion; don't weaken the guard |
| Conversational questions ("why was I charged?") abstain in mock mode | The mock model is deliberately strict; rephrase, or use `LLM_PROVIDER=anthropic` |
| `npm run fit` exits 1 | A required feature isn't available on a listed platform: redesign or change platform |
| `LLM_PROVIDER=anthropic requires ANTHROPIC_API_KEY` | Set the key, or stay in mock mode |

## Known limitations

- PII redaction is pattern-based. Names ("Ana Silva") are not detected; production needs entity recognition and a
  security-reviewed pattern list.
- BM25 only: paraphrases miss (see H04). The live model helps generation, not retrieval.
- The latency criterion is measured offline here (near zero); the real number comes from pilot telemetry.
- No HTTP API or UI. The engagement artefacts and evals are the focus. C1 shows a full API and chat UI to adapt.

## Exercises

1. **Exercise 4 in Book 13.** Add a shipment reference format (`HBL-2026-000123`) as PII. Add a ticket containing
   one, watch the redaction counts change, and add a test.
2. **Fix H04 without touching the dev set.** Add embeddings (reuse project 06's hybrid search with RRF) and confirm
   the holdout score improves while dev stays at 22/22.
3. **Platform switch.** Add `message_batches` to `requiredFeatures` for a nightly summary job and run `npm run fit`.
   Then write the redesign for Bedrock (queue + workers).
4. **Permission matrix.** Generate golden questions automatically: for each restricted policy, ask its key question
   as every user outside its groups, expecting `abstain`.
5. **Live comparison.** Run `LLM_PROVIDER=anthropic npm run eval` and compare per-category results and the holdout
   gap with the mock. Which criteria change, and why?
6. **Weekly status.** Use `docs/fde-templates/status-update.md` to write week 6 of this engagement from the
   acceptance report and the discovery notes' open questions.
