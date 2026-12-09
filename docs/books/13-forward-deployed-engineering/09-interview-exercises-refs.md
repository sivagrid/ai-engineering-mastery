# Interview Questions and Answers

FDE interviews usually combine a coding round, a system-design round, a **customer case round** (decompose a vague
problem live) and behavioural questions. These answers show the shape of a strong response.

**1. What does a Forward Deployed Engineer do, and how is it different from a solutions engineer?**
An FDE builds and ships production systems inside a customer's environment and owns the outcome: discovery, scoping,
building, evals, pilot and handoff. A solutions engineer typically focuses on pre-sales demos and technical fit. The
FDE writes the production code, and is measured on adoption and business impact.

**2. A customer says "we want to use AI in customer support". What do you do in the first week?**
Interview agents, leads, the knowledge owner and security; collect real tickets; observe the workflow; measure the
baseline (volume, handle time, error rate). List candidate use cases, score them on value, feasibility,
verifiability, error tolerance and time to value, and propose one with a success-criteria draft. In parallel, start
the data-access requests and the security review, because they have the longest lead time.

**3. How do you decide whether a use case suits an LLM?**
It should be language-heavy (reading, writing, retrieving, classifying), have available data, be verifiable against
a source or by an expert quickly, and tolerate occasional errors through human review or cheap correction. If a
deterministic rule or a search box solves it, recommend that. If outcomes can't be verified, you can't prove value.

**4. How do you agree success criteria with a customer?**
Each criterion gets a metric, a threshold, a measurement method and an owner, agreed before building. Mix offline
metrics (correctness, citation accuracy, abstention on a golden set), operational metrics (latency, cost) and the
business metric the sponsor cares about. Offline metrics gate the pilot; the business metric justifies production.

**5. How do you build a golden set when the SMEs are busy?**
Start from real questions in tickets or logs; ask SMEs only for reference answers and sources, in short batches.
Include 15–25% unanswerable questions and permission-restricted questions. Resolve SME disagreements as policy
questions with the business. Freeze a hidden test split and version the set in git.

**6. The customer mandates a specific cloud platform. How does that change your design?**
Check feature availability for that platform during scoping: partner-operated platforms support a subset (for
example, Message Batches and `inference_geo` are not available on Bedrock, per the docs verified 2026-12-09). Keep
the platform client and model IDs behind an interface and in configuration, design around missing features, and run
the eval suite on the target platform before launch.

**7. How do you keep customer PII away from the model provider?**
Minimise what's sent; redact identifiers (emails, phone numbers, account ids) at the network boundary or before
indexing; assert at the egress point that no PII patterns remain and refuse the request if they do; log metadata
rather than raw text; and document the data flow for the security team.

**8. How do you enforce document permissions in a RAG system?**
Every chunk carries its source's allowed groups; every query carries the user's groups from the identity provider;
filter inside retrieval before ranking, so restricted text never reaches the prompt. Test with golden-set questions
from users who must not see the answer, expecting abstention.

**9. Your eval shows 78% correctness against an 85% target, two weeks before the pilot. What do you do?**
Break failures down by category and cause: retrieval misses, missing or conflicting content, generation errors.
Fix the largest category first (often content or chunking), re-run, and report honestly with the trend and a plan. If
the gap can't close in time, propose a narrower pilot scope (the categories that pass) rather than lowering the bar
silently.

**10. How do you run a security review efficiently?**
Start in week one with a data-flow diagram and a draft answer bank: data handled, model platform and region,
retention and training terms (from official sources), access control, injection handling, logging, incident response
and the kill switch. Meet the reviewers early to learn their concerns, and design to the strictest reasonable answer.

**11. What makes a pilot succeed?**
Clear go/no-go criteria agreed beforehand; real users in their existing tool; a baseline; feedback attached to traces;
weekly reviews that turn failures into golden-set cases; and long enough duration for novelty to wear off.

**12. How do you hand off a system so the customer can own it?**
A runbook covering deploy, rollback, re-index and credential rotation; dashboards and alerts in their monitoring;
evals in their CI; a content-ownership process; a decision log; and pairing sessions where their engineers do the
work. Success is the customer shipping changes without you.

**13. Behavioural: tell me about a time you said no to a customer.**
Use situation, task, action, result. Strong answers show reframing ("not fully automated replies yet; a copilot
first, with these numbers"), evidence, and a path to what they wanted. Avoid stories where you simply refused, or
where you agreed to something you knew wouldn't work.

**14. Case round: a bank wants an assistant that answers questions about internal lending policy. Outline your approach.**
Clarify users (loan officers?), volume, current process and error cost. Identify the data (policy documents,
versions, owners, permissions by role and region). Propose a read-only RAG copilot with citations and abstention;
success criteria on a golden set built with credit-policy SMEs; strict permission filtering; PII minimisation (policy
questions shouldn't need customer data); a platform that fits the bank's cloud and residency rules; a security review
started immediately; a pilot with one team; evals in CI; and a handoff plan. Name the risks: conflicting policy
versions, regulator expectations on explainability, and over-reliance.

**15. How do you work effectively in a customer's unfamiliar codebase?**
Read the README, build and CI files; run the tests first; trace one request end to end; follow their conventions;
write a short map (a CLAUDE.md); keep pull requests small and reviewable in their process. Use AI coding tools only
as their policy allows, through their approved platform.

# Exercises and Solutions

## Exercise 1: Score use cases

Take the four candidates in the Use-Case Selection chapter and add a fifth from your own experience. Score all five,
apply the vetoes and write a one-paragraph recommendation for a sponsor.

**Solution sketch:** run `npm run scope` in capstone C4, add your candidate to `engagement/use-cases.json`, and
compare your manual scores with the generated ranking. A good recommendation names the winner, why it wins on
feasibility and verifiability (not just value), and what it unlocks next.

## Exercise 2: Write success criteria

For the copilot, write six success criteria with metric, threshold, measurement and owner, including one business
metric.

**Solution sketch:** see `engagement/success-criteria.json` in C4. Check that each criterion is measurable before the
pilot (except the business metric), and that abstention and permission tests are included.

## Exercise 3: Platform fit

The customer switches its mandate from Claude Platform on AWS to Bedrock, and your design uses Message Batches for a
nightly re-summarisation job. What breaks and what do you change?

**Solution:** add `message_batches` to `requiredFeatures` in `engagement/brief.json`; `npm run fit -- bedrock` then reports it as a gap (Message Batches are unavailable on Bedrock, per the verified table).
Replace the batch job with a queue and rate-limited workers calling the Messages API, budget for the cost difference
(batches are discounted), update the model IDs to the `anthropic.`-prefixed form, and re-run the eval on Bedrock.

## Exercise 4: Break the egress guard

Add a ticket containing a new identifier format (for example a shipment reference like `HBL-2026-000123` that the
customer considers personal data). Show that the egress guard misses it, then fix it.

**Solution:** add a pattern to `src/data/pii.ts`, add a unit test with the new format, and confirm `npm test` and
`npm run eval` still pass. Discuss why redaction patterns are configuration the customer's security team should
review.

## Exercise 5: Permission test

Add a golden-set question about the EMEA escalation policy asked by an APAC agent. What should the expected outcome
be?

**Solution:** the expected outcome is an abstention (`"expected": "abstain"`), because the ACL filter must remove the
EMEA document before ranking. If the copilot answers, the permission filter is broken: a launch blocker.

## Exercise 6: Status update

Write a weekly status update for week 5 in which the security sign-off is late and correctness is 83% (target 85%).

**Solution sketch:** status AMBER (or RED if the pilot date is now at risk), numbers with the trend, the failure
categories being fixed, the sign-off as a risk with an owner and a specific ask of the sponsor, and the decision
needed (start the pilot on time with a narrower scope, or delay).

## Exercise 7: Handoff drill

Generate the handoff runbook with `npm run report`, then hand it to a colleague who hasn't seen the project. Ask them
to re-index after adding a document and to run the eval, using only the runbook. Fix every gap they hit.

# References

Last verified 2026-12-09.

| Resource | URL |
|---|---|
| Claude in Amazon Bedrock | https://platform.claude.com/docs/en/build-with-claude/claude-in-amazon-bedrock |
| Claude Platform on AWS | https://platform.claude.com/docs/en/build-with-claude/claude-platform-on-aws |
| Claude Models on Google Cloud (Anthropic managed) | https://platform.claude.com/docs/en/build-with-claude/claude-models-on-google-cloud/anthropic-managed |
| Claude API models overview | https://platform.claude.com/docs/en/about-claude/models/overview |
| Anthropic: Building effective agents | https://www.anthropic.com/engineering/building-effective-agents |
| Model Context Protocol | https://modelcontextprotocol.io |
| Claude Code memory (CLAUDE.md) | https://code.claude.com/docs/en/memory |
| OWASP Top 10 for LLM Applications | https://owasp.org/www-project-top-10-for-large-language-model-applications/ |
| NIST AI Risk Management Framework | https://www.nist.gov/itl/ai-risk-management-framework |
| Academy: verified Claude facts | `docs/references/claude-verified-facts.md` |
| Academy: FDE templates | `docs/fde-templates/` |
