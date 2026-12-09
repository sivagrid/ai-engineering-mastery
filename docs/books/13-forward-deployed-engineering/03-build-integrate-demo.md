# Prototyping That Survives Contact

FDE prototypes are built fast, but on the customer's data and with production in mind. A prototype that has to be
rewritten for the pilot wastes the most valuable weeks of the engagement.

## The first two weeks

| Day | Goal |
|---|---|
| 1–2 | Repository in the customer's source control (or a mirror), CI running tests, config through environment variables, a mock LLM provider so everything runs offline |
| 3–4 | Ingest one real data source end to end; inspect the chunks by eye |
| 5 | First golden set (even 20 questions) and an eval script |
| 6–8 | Retrieval + generation with citations; first eval run; failure review with an SME |
| 9–10 | Fix the top failure categories; second eval run; demo to the sponsor with the numbers |

Ship the eval script before the second feature. Everything after day 5 is judged by it.

## Prototype rules

- **Same architecture as production, smaller scale.** Interfaces for the LLM client, the index and the document
  loaders from day one, so production swaps implementations instead of rewriting code.
- **Mock provider by default.** Tests and demos run without credentials, and nobody burns budget in CI.
- **Configuration, not code, for anything environment-specific:** model IDs, endpoints, regions, thresholds.
- **Deterministic tests for the deterministic parts:** parsing, redaction, permissions, routing. Evals for the rest.
- **No hidden manual steps.** If ingestion needs a script run in a certain order, the CLI does it.
- **A README a customer engineer can follow on their own.** If they can't run it, they can't own it.

## Messy data is the real work

Customer data is never clean. Expect, in roughly this order of frequency:

| Problem | Example | Handling |
|---|---|---|
| Duplicates | The same ticket exported twice | Deduplicate on a stable key |
| Empty or broken rows | Trailing blank lines, half-written records | Skip with a counted warning |
| Inconsistent formats | Dates as `2026-03-04`, `04/03/2026`, `March 4` | Normalise; flag ambiguous ones |
| Quoted commas and newlines | CSV fields with embedded commas | A real CSV parser, not `split(",")` |
| Stale content | Two versions of the same policy | Prefer the newest; report conflicts to the owner |
| Sensitive data in free text | Emails and phone numbers in ticket bodies | Redact before indexing or before egress |
| Missing metadata | Documents without owner or permissions | Default deny; ask the owner |

Always produce an **ingestion report**: records read, skipped (with reasons), duplicates removed, redactions made.
It builds trust with the data owner and catches problems before they become eval failures. C4's
`npm run ingest` prints one.

# Integrating with Enterprise Systems

The model call is the easy part. The integration (where data comes from, where answers appear, who is allowed to see
what) decides whether anyone uses the system.

## Common integration points

| Integration | Typical approach | Watch out for |
|---|---|---|
| Document stores (wiki, SharePoint-style sites, drives) | Scheduled export or API sync into your index | Permissions must travel with the documents |
| Ticketing and CRM | Read API for context; a sidebar app for agents | Rate limits; PII in every field |
| Identity provider | OIDC/SAML login; group claims for permissions | Group names differ from org-chart names |
| Data warehouse | Read-only views for analytics questions | Let the database do the maths; never let the model compute totals itself |
| Internal APIs | Tools (function calling) or MCP servers (Book 08) | Least privilege; read-only first; confirmation for writes |
| Chat tools | A bot or app in the customer's chat platform | Threading, mentions, rate limits |

**MCP is a good fit for FDE work.** Wrapping a customer system as an MCP server (Book 08, project 11) gives one
integration that works for the customer's own agents, Claude Code and future tools. Start with read-only tools that
have clear descriptions, strict input schemas and audit logging.

## Permission-aware retrieval, concretely

Every indexed chunk carries the permissions of its source document. Every query carries the user's groups. The index
filters **before** ranking:

```ts
function search(query: string, user: { groups: string[] }, k = 5) {
  return index
    .filter((chunk) => chunk.allowedGroups.some((g) => user.groups.includes(g))) // ACL first
    .map((chunk) => ({ chunk, score: bm25(query, chunk) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}
```

Then **test it like a feature**: the golden set includes questions asked by users who must *not* see the answer, and
the expected result is an abstention. C4 includes such cases.

## Write actions

When the assistant can change things (update a ticket, issue a refund), add, in this order:

1. A **dry-run** mode that shows what would happen.
2. **Human confirmation** for each write, with the exact change displayed.
3. **Limits**: amounts, rates, allowed fields.
4. An **audit trail** linking each write to the user, the request and the model output.
5. A **kill switch** the customer can flip without a deployment.

Most first engagements should ship read-only. Writes come after trust is established through measured accuracy.

# Working in Unfamiliar Codebases

FDEs often work in a customer's repository they have never seen, under time pressure. A repeatable routine helps.

## The first hour in a new repository

1. **Read the README, the build files and the CI configuration.** They tell you the real commands.
2. **Run the tests before changing anything.** Know which failures are pre-existing.
3. **Find the entry points:** HTTP routes, queue consumers, CLI commands. Follow one request end to end.
4. **Map the boundaries:** where data comes in, where it's stored, which external services are called.
5. **Find the conventions:** error handling, logging, configuration, test style. Copy them.
6. **Write a short map** for yourself and the next person (it becomes the CLAUDE.md, below).

## Using Claude Code on customer code

Claude Code (Book 04) speeds up all of this, within the customer's rules:

- **Check policy first.** Confirm the customer allows AI coding tools on this codebase and through which platform.
  Claude Code can be configured to use cloud-platform endpoints; follow their approved setup.
- **Explore in plan mode**, read-only: "Map this repository: entry points, modules, data flow, how to run tests."
- **Write a project CLAUDE.md** with the commands and conventions you learned, and commit it if the team agrees. It
  helps the customer's engineers after you leave (templates in `claude-toolkit/claude-md-templates/`).
- **Use hooks for guardrails:** block edits to migrations or secrets, run tests on stop (`claude-toolkit/kit/`).
- **Keep changes reviewable:** small pull requests in the customer's process, with tests, written so their reviewers
  can approve them without you in the room.

## Matching the customer's standards

Your code will outlive the engagement. Follow their language version, lint rules, branching model, review rules and
deployment process even when you would choose differently. Propose improvements separately, with reasons. Nothing
damages an engagement faster than a platform team refusing to deploy code that ignores their standards.

# Demos That Build Trust

Demos are where sponsors decide whether to keep investing. A good demo is honest, specific and about their work.

## Structure (15 minutes)

1. **The problem, in their numbers** (1 min): "Agents handle 1,200 policy questions a week, averaging 6 minutes each."
2. **The workflow, live** (6 min): a real agent's question, the answer with citations, clicking a citation to the
   source. Use their data and their vocabulary.
3. **An honest failure** (2 min): show a question it abstains on, or gets wrong, and what you're doing about it. This
   builds more trust than a flawless demo.
4. **The eval results** (3 min): criteria table, trend, top failure categories.
5. **The decision you need** (3 min): "To start the pilot on 3 March we need 10 pilot users and security sign-off by
   24 February."

## Demo hygiene

- Rehearse with the exact data and environment. Have a recorded fallback if the network fails.
- Never demo questions you tuned the prompt on as if they were representative. Say what the eval says.
- Don't show features that aren't built ("imagine it could also..."). Put them on a roadmap slide, clearly labelled.
- Check what's on screen: no other customers' data, no credentials, no internal chat.
- Send a short written summary afterwards with the decisions and next steps.
