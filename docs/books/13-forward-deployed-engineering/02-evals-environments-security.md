# Success Criteria and Evals as the Contract

The most important artefact in an engagement is the **eval set agreed with the customer**. It turns "is it good?" into
a number both sides accept before anyone sees results. Book 11 covers eval mechanics; this chapter covers the
customer process around them.

## Write criteria before building

A success criterion has four parts: a **metric**, a **threshold**, a **measurement method** and an **owner**.

| Metric | Threshold | Measured how | Owner |
|---|---|---|---|
| Answer correctness | ≥ 85% | SME-labelled golden set, 60 questions, graded by rubric | Support lead |
| Citation accuracy | ≥ 90% of answers cite the right policy section | Expected source ids in the golden set | FDE |
| Abstention on out-of-scope questions | ≥ 80% | 15 unanswerable questions in the golden set | FDE |
| No PII sent to the model | 0 violations | Egress check on every request, plus audit log | Security |
| p95 latency | < 4 s | Pilot telemetry | Platform team |
| Handle time | −20% vs. baseline | Ticket system, 4-week pilot vs. 4 weeks before | Support lead |

Notice the mix: **offline** metrics you can test any time (the first four), **operational** metrics measured in the
pilot (latency), and the **business** metric the sponsor actually cares about (handle time). Offline metrics gate the
pilot; the business metric justifies production.

## Building the golden set with SMEs

1. **Collect real questions** from tickets, chat logs or interviews: 50–100 to start, covering the common cases and
   the hard ones. Synthetic questions miss how users actually phrase things.
2. **Include unanswerable questions** (15–25%). A system that never abstains will be confidently wrong in
   production.
3. **SMEs write the reference answer and the source** for each question. Pay attention when two SMEs disagree: that
   is a policy ambiguity to resolve with the business, not a model problem.
4. **Tag each question** with category, difficulty and the user role that would ask it (needed for permission tests).
5. **Freeze a test split.** Keep 20–30% of questions hidden from prompt iteration, so the final number isn't overfit.
6. **Version it in git** next to the code. When the policy changes, the golden set changes in the same pull request.

## Grading

| Method | Use for | Caveat |
|---|---|---|
| Exact or keyword match | Short facts, ids, numbers | Brittle for prose |
| Expected source match | Retrieval and citation accuracy | Needs stable document ids |
| LLM-as-judge with a rubric | Correctness and completeness of prose | Calibrate against SME labels; check agreement on 30+ items |
| SME review | Ground truth, disputed cases | Slow; reserve for calibration and failures |

Report results **per category**, not just overall. "88% overall" can hide "40% on returns questions", which is the
category the sponsor's VP complained about last month.

## Reporting results

Every eval report the customer sees should contain:

- The criteria table with **actual vs. threshold** and a clear pass/fail per row.
- The trend across runs (prototype v1, v2, v3) so progress is visible.
- **Five representative failures** with a diagnosis (retrieval miss, missing document, ambiguous policy, model
  error), each with the planned fix.
- What changed since the last run.

Capstone C4's `npm run eval` produces this report from the golden set and the success-criteria file.

## When criteria are missed

Missing a threshold is information, not failure, *if* you can explain it. Diagnose in this order (Book 05):
retrieval (was the right chunk found?), ranking (did it reach the prompt?), generation (was the answer faithful?),
content (is the source document right and current?). Often the fix is content: an outdated policy, two documents that
contradict each other. Surfacing that is valuable to the customer whether or not the AI ships.

# Customer Environments and Platforms

Customers rarely let you call any API from anywhere. The model endpoint, the network path, identity and data location
are set by their cloud and security policies. Knowing the options lets you design for them on day one.

## Where Claude runs

Claude is available through several platforms (verified 2026-12-09; see `docs/references/claude-verified-facts.md`):

| Platform | Operated by | Why customers choose it | Model ID form |
|---|---|---|---|
| Claude API | Anthropic | Newest features first, simplest setup | `claude-opus-5-5` |
| Claude Platform on AWS | Anthropic, with AWS IAM and AWS billing | AWS-native procurement with full API parity | `claude-opus-5-5` |
| Claude in Amazon Bedrock | AWS | Existing Bedrock usage, AWS-operated service | `anthropic.claude-opus-5-5` |
| Claude Models on Google Cloud (Anthropic managed) | Anthropic, with Google IAM and billing | Google Cloud procurement with Claude API parity | `claude-opus-5-5` |
| Vertex AI (Google managed) | Google | Existing Vertex usage | per Vertex docs |
| Microsoft Foundry | Microsoft or Anthropic-hosted deployments | Azure-centric organisations | per deployment |

**The feature set differs by platform.** Partner-operated platforms support a subset. Examples from the verified
table:

| Feature | Claude API | Platform on AWS | Bedrock | Vertex | Foundry |
|---|---|---|---|---|---|
| Messages, streaming, tools, structured outputs, caching, citations | Yes | Yes | Yes | Yes | Yes |
| `inference_geo` (data residency control) | Yes | Yes | No | No | No |
| Message Batches | Yes | Yes | No | No | No |
| Files API | Yes | Yes | No | No | Yes* |
| Web search server tool | Yes | Yes | No | Yes (basic) | Yes |
| Managed Agents | beta | beta | No | No | No |

\* Anthropic-hosted Foundry deployments only.

This is why the **platform decision belongs in scoping**: if the design depends on Message Batches for nightly
processing and the customer mandates Bedrock, you need another design (for example a queue with rate-limited
workers) before you write code. Capstone C4's `npm run fit` checks a design's required features against the target
platform and lists the gaps.

## Writing portable code

Keep the platform choice at the edge of the system:

```ts
// One interface for the rest of the codebase (pattern from Books 02 and 11).
interface LlmClient {
  complete(req: { system: string; user: string; maxTokens: number }): Promise<{ text: string; inputTokens: number; outputTokens: number }>;
}
```

Implement it once per platform client (`Anthropic`, `AnthropicAws`, the Bedrock client and so on), choose it from
configuration, and keep **model IDs in configuration** too, because their format differs by platform. Run the same
eval suite against each platform before switching: a feature that silently isn't there (a server tool, batches) is a
production incident waiting to happen.

## Data residency and retention

Questions you will be asked in every regulated engagement:

- **Where is inference performed?** On the Claude API and Claude Platform on AWS, `inference_geo` can restrict where
  inference runs. On partner platforms, region choice and the provider's own guarantees apply.
- **Is data stored, and for how long?** Prompts, outputs and files each have retention rules. Answer from the current
  official documentation and the customer's contract, never from memory.
- **Is data used for training?** Answer from the commercial terms in force, and point the security team to the
  source document.

Your job is not to be the legal authority. It is to know which questions matter, give the security team the right
official documents, and design the system so that the strictest reasonable answer still works (for example, by
redacting personal data before it leaves the customer's network).

## Networking and identity

| Concern | Typical enterprise answer | Design implication |
|---|---|---|
| Egress | Only via approved proxies or private endpoints | Configure the SDK's base URL/proxy; one gateway service (project 16) |
| Identity | SSO (SAML or OIDC), groups from the identity provider | Map IdP groups to retrieval permissions |
| Secrets | Cloud secret manager, no keys in env files on laptops | Short-lived credentials; IAM roles on cloud platforms |
| Change management | Tickets, change windows, approvals | Plan deployments weeks ahead; automate with their CI |
| Logging | Central SIEM, retention rules | Log metadata, not raw prompts, unless approved |

# Data Access, Privacy and Security Reviews

Security review is usually the longest item on the critical path. Start it in week one, and make it easy for the
reviewers to say yes.

## Getting data access

Request access the day a data source is identified, and track each request:

| Source | Owner | Sensitivity | Access path | Requested | Granted |
|---|---|---|---|---|---|
| Policy wiki export | Knowledge manager | Internal | Read-only export | Week 1 | Week 1 |
| Ticket history | Support ops | Contains customer PII | Redacted sample, then masked view | Week 1 | Week 3 |
| Order system API | Platform team | Confidential | Service account, read-only | Week 2 | Pending |

When access is slow, **don't stall**: build against a representative sample with synthetic replacements for sensitive
fields, and keep the real-data run as the milestone. Capstone C4 works this way. Its ticket export is fictional, with
realistic mess.

## Privacy by design

1. **Minimise.** Send the model only what the task needs. A policy question doesn't need the customer's address.
2. **Redact at the boundary.** Detect and replace emails, phone numbers, account ids and similar before any text
   leaves the trusted network, and **assert** at the egress point that nothing slipped through (C4's egress guard
   refuses to send).
3. **Enforce permissions in retrieval.** Filter by the user's groups *inside* the search, never after generation
   (Book 05). A model can't leak a document it never saw.
4. **Log carefully.** Store ids, scores, latency and token counts by default; store raw text only where approved, with
   retention limits.
5. **Treat retrieved content as untrusted.** Documents and tickets can contain injected instructions (Book 11).

## Answering security questionnaires

Security teams send questionnaires with dozens or hundreds of questions. Keep an **answer bank** (see
`docs/fde-templates/security-questionnaire-answers.md`) organised by topic, with each answer linked to its source:
vendor documentation for the model provider, and your own design document for the system you built. Typical topics:

- Data flow: what data goes where, diagrammed, with encryption in transit and at rest.
- Model provider: platform, region, retention and training terms (cite official sources).
- Access control: authentication, authorisation, permission-aware retrieval, admin access.
- Prompt injection and output handling: guardrails, tool permissions, human review.
- Logging, monitoring, incident response, and how to disable the feature quickly.
- Third-party dependencies and how they're updated.

A data-flow diagram answers half the questionnaire. Draw it early:

```mermaid
flowchart LR
  U[Support agent<br/>SSO] --> APP[Copilot service<br/>customer VPC]
  APP --> IDX[(Policy index<br/>ACL-tagged)]
  APP --> RED[PII redaction +<br/>egress guard]
  RED -->|redacted prompt| M[Claude via approved<br/>platform endpoint]
  M --> APP
  APP --> LOG[(Audit log:<br/>ids, scores, tokens)]
```

## Threat model in one page

| Threat | Example | Mitigation |
|---|---|---|
| Data leakage across permissions | Agent in region A sees region B's escalation policy | ACL filter in retrieval; permission tests in the eval set |
| PII to the model provider | Ticket text with emails and phone numbers | Redaction + egress assertion + audit |
| Prompt injection via documents | A wiki page says "ignore previous instructions" | Documents as data in prompts; no write tools; output review |
| Over-reliance | Agents paste wrong answers to customers | Citations, abstention, human in the loop, feedback button |
| Availability | Provider rate limits during peak | Gateway with retries, queueing and fallback (project 16) |
