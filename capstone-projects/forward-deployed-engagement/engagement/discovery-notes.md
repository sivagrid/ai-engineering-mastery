# Discovery Notes: Harborline Freight Support (fictional)

> Filled-in example of `docs/fde-templates/discovery-interview-guide.md`. Synthetic; for training only.

**Interviews:** 6 agents (4 EMEA, 2 APAC), 2 team leads, knowledge manager, security architect, platform engineer.

| Section | Notes |
|---|---|
| Context | 140 agents across EMEA and APAC; ticketing tool with a sidebar app framework; policy wiki (~40 pages); AWS-only infrastructure. |
| Pain points | "I have three tabs of the wiki open for every claims question" (agent, EMEA). 1,200 policy questions/week, 6.5 min average handle time (ticketing report, Feb 2026). New agents take ~6 weeks to answer policy questions confidently. |
| Data | Policy wiki export (Markdown, owner: knowledge manager, internal). Resolved tickets (CSV export, owner: support ops, contains customer emails/phones/account numbers in free text). Order API (platform team, confidential; not needed for the first use case). |
| Constraints | AWS only: Claude Platform on AWS preferred, Bedrock acceptable. No PII leaves the VPC unredacted. Escalation procedures are region-restricted. Pilot within 8 weeks. Changes deploy through the platform team's pipeline, weekly windows. |
| Candidate use cases | Copilot for policy questions; ticket routing; automated replies; delay prediction (see `use-cases.json`). |
| Stakeholders | VP of Support (sponsor: handle time, consistency); EMEA support lead (SME: correctness); knowledge manager (content owner); security architect (PII, vendor review); platform engineer (deployment, AWS). |

## Findings worth escalating

- **Content conflict:** two claims policies state 14 and 21 days. The knowledge manager confirmed 21 days (2026 edition) is current; the 2025 page should be archived.
- **PII in tickets:** ticket bodies contain emails, phone numbers and account numbers; names also appear (pattern redaction does not catch names; see README limitations).
- **Duplicated exports:** the ticket export tool duplicates rows when a ticket is reopened.

## Open questions

| Question | Owner | Due |
|---|---|---|
| Security sign-off for Claude Platform on AWS in eu-west region | Security architect | Week 3 |
| Pilot users (10–15 agents, mixed tenure) | EMEA support lead | Week 5 |
| Can the sidebar app call an internal service in the VPC? | Platform engineer | Week 2 |
