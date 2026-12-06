---
description: Produces a risk-based test plan for a feature or change. Use when the user asks what to test, for a test plan, or before implementing a non-trivial feature.
argument-hint: "[feature or file]"
---

# Risk-based test plan for: $ARGUMENTS

1. Read the relevant code or spec. List the behaviours that matter to users.
2. Rank risks by likelihood × impact (money, data loss, security, availability).
3. For each risk give: test level (unit/integration/e2e/manual), concrete cases (happy path, boundaries, failure modes), and test data.
4. Mark what can be automated now and what needs follow-up.
Output a Markdown table followed by the five highest-priority test cases written as `it("...")` names.
