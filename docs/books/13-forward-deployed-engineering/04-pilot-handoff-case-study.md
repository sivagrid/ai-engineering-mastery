# From Pilot to Production

A prototype proves the system *can* work. A pilot proves it *does* work for real users in their real workflow. Many
AI projects stall between the two, in "pilot purgatory", because nobody defined what the pilot had to prove.

## Designing the pilot

| Decision | Good default |
|---|---|
| Users | 10–30 volunteers plus a few sceptics, from one team |
| Duration | 3–6 weeks: long enough for novelty to wear off |
| Placement | Inside the tool they already use (sidebar, chat), not a separate website |
| Human in the loop | Users decide what to do with every answer |
| Feedback | One-click thumbs up/down with an optional comment, attached to the trace |
| Baseline | The same metrics from the same team in the weeks before the pilot |
| Exit criteria | The success-criteria table, agreed before the pilot starts |

Write the **go/no-go decision rule** down before the pilot: "If offline criteria stay green, pilot satisfaction is at
least 70% and handle time improves by at least 10%, we proceed to rollout." Then the decision is about evidence, not
mood.

## What to watch during the pilot

- **Usage:** daily active users, questions per user, and the drop-off after week one.
- **Quality:** thumbs-down rate and comments, reviewed weekly with an SME; new failures go into the golden set.
- **Operational:** latency p50/p95, errors, cost per answer, rate-limit events.
- **Safety:** redaction counts, blocked egress attempts, permission-filter hits.
- **Business:** the metric the sponsor cares about, measured the same way as the baseline.

Hold a **30-minute weekly review** with the product owner and an SME: numbers, five interesting traces, decisions.

## Production readiness

Before rollout, walk the Book 11 readiness checklist with the customer's platform team. The items that most often
block FDE launches:

| Item | Question |
|---|---|
| Ownership | Which customer team is on call for this? |
| Monitoring | Are dashboards and alerts in *their* monitoring system? |
| Cost | Is there a budget, a quota and an alert at 80%? |
| Capacity | Are rate limits sized for peak, with queueing or fallback? |
| Rollback | Can they disable the feature without a deployment? |
| Evals in CI | Does a prompt or model change run the golden set before merge? |
| Content ownership | Who updates the documents, and does re-indexing happen automatically? |
| Model lifecycle | Who tracks model deprecations and runs evals before switching? |

## Rollout

Roll out in stages: pilot team → one department → everyone, with a hold point between stages where the criteria are
re-checked. Feature flags per team make this easy and give you the kill switch for free.

# Handoff and Enablement

An engagement succeeds when the customer runs the system without you. Plan the handoff from the start, not in the
last week.

## The handoff package

| Artefact | Contents |
|---|---|
| Handoff runbook | Architecture, components, owners, how to deploy, roll back, re-index, rotate credentials |
| Operations guide | Dashboards, alerts and what to do for each; common incidents and fixes |
| Eval guide | How to run the golden set, add questions, read the report, gate changes in CI |
| Content guide | How documents get into the index, who approves changes, how conflicts are reported |
| Decision log | Why the system is built the way it is (so nobody "simplifies" away a safety control) |
| Roadmap | Known gaps, next use cases, ideas from the pilot, each with an estimate of value |

C4's `npm run report` generates the runbook skeleton from the engagement configuration and the latest eval results,
so the document matches the system.

## Enablement

- **Pair on real tasks** in the last weeks: the customer's engineers drive, you navigate. Have them do a deployment,
  add a golden-set question, fix a retrieval failure.
- **Run a failure drill:** disable the model endpoint in staging and walk through the runbook together.
- **Record short walkthroughs** of the architecture and the eval workflow.
- **Leave the CLAUDE.md, skills and hooks** you used, so their engineers start with the same context you had.

## Signs the handoff worked

The customer team ships a change without asking you, adds questions to the golden set on their own, and plans the
next use case themselves.

# Communication and Stakeholder Management

Technical excellence doesn't save an engagement that communicates badly. Most escalations come from surprises, not
from failures.

## The weekly status update

Send one every week, short enough to read on a phone:

```
Status: GREEN / AMBER / RED   (one line on why)

Done this week
- Second eval run: correctness 81% → 87% (target 85%), citations 92%
- Ticket export ingested (1,204 records; 37 duplicates removed; 412 redactions)

Next week
- Pilot user onboarding (10 agents, EMEA team)

Risks and asks
- RED: security sign-off still pending; pilot start at risk. Ask: sponsor to escalate by Wed.
- Order API access pending (owner: platform team)

Decisions needed
- Include returns policy v2 (draft) in the index? Owner: support lead
```

Rules: lead with the status; give numbers rather than adjectives; every risk has an owner and an ask; never let a
red item appear for the first time in a steering meeting.

## Managing expectations

- **Under-promise on dates, over-communicate on progress.** Enterprise dependencies (access, reviews) slip; say so
  early.
- **Separate "the model can't" from "the data doesn't".** Many quality problems are content problems; show the
  evidence.
- **Make trade-offs explicit:** "We can add the second data source or start the pilot on time, not both. Which
  matters more?"
- **Document decisions in writing** after every meeting that makes one.

## Feeding the product team

You see patterns no one else sees: the feature three customers needed, the error message that confused everyone, the
documentation gap. Write short field reports with evidence (anonymised). This loop is a core part of the FDE role at
model providers and AI software companies.

# Case Study: The Harborline Support Copilot

Capstone C4 (`capstone-projects/forward-deployed-engagement/`) simulates this engagement end to end. Harborline
Freight is a fictional logistics company; the data is synthetic.

## Brief

Harborline's 140-person support team answers questions from shippers about claims, delivery exceptions, hazardous
goods and refunds. Agents search a policy wiki and past tickets; average handle time on policy questions is 6.5
minutes. The VP of Support wants "AI for support". The constraints:

- All AWS: the model must be reached through an AWS-based Claude platform (Claude Platform on AWS or Bedrock).
- No customer personal data may leave the VPC unredacted.
- Policies are regional: the EMEA escalation policy is visible only to the EMEA team.
- Pilot must start within eight weeks.

## Discovery findings

Interviews with six agents, two team leads, the knowledge manager and security produced four candidate use cases (the
worked example in the Use-Case Selection chapter). The copilot scored highest. Key findings:

- 58% of sampled tickets were policy lookups answerable from the wiki.
- The wiki had two conflicting versions of the claims deadline (14 vs. 21 days): a content problem to raise, not a
  model problem.
- Ticket exports contained emails, phone numbers and account numbers in free text.

## Design decisions

| Decision | Reason |
|---|---|
| Read-only copilot in the agent's ticket sidebar | Human in the loop; fastest path to trust |
| BM25 retrieval with ACL filtering, citations required | Small corpus, precise policy vocabulary, permission rules |
| Redaction before indexing ticket text, plus an egress guard | "No PII leaves the VPC" as an enforced invariant |
| Platform: Claude Platform on AWS, with Bedrock as the alternative | AWS mandate; feature-fit check showed both cover the design (no batches or Files API needed) |
| Abstain below a retrieval-score threshold | Out-of-scope questions must not get confident answers |

## Success criteria and results

The engagement's `success-criteria.json` encodes the criteria table from the evals chapter. C4's offline run (mock
model, deterministic) produces an acceptance report; with a live model the numbers change and the same report format
applies. The point of the exercise is the workflow: criteria agreed first, eval automated, failures diagnosed by
category, report generated for the sponsor.

## What happened next (in the simulation narrative)

The claims-deadline conflict went to the knowledge manager and was fixed in the wiki: the copilot's first business
win came before launch. The pilot started in week seven with 12 EMEA agents. The ticket-classification use case became
the next engagement.

# Anti-Patterns

| Anti-pattern | Symptom | Instead |
|---|---|---|
| Demo-driven development | Impressive demo, no eval, pilot stalls | Golden set by day 5; numbers in every demo |
| Boiling the ocean | Five data sources and three use cases in the prototype | One use case, one source, then widen |
| Platform surprise | Design needs a feature the mandated platform lacks | Feature-fit check during scoping |
| Security last | Review starts after the prototype; launch slips months | Data-flow diagram and questionnaire in week one |
| Hero mode | Only the FDE can deploy or debug | Pairing, runbooks, customer-owned CI |
| Shadow scope | Unwritten promises in meetings | Written scope, out-of-scope list, decision log |
| Model blame | Every failure called "hallucination" | Diagnose retrieval, content and generation separately |
| Silent red | Bad news first appears in a steering meeting | Weekly status with owners and asks |
