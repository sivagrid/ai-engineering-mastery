# Code Review Workflows

## 1. Self-review before a PR (interactive)

```text
/review                                  # built-in review of the current diff (alias of /code-review)
```

Or a dedicated, fresh-context reviewer:

```text
Use the code-reviewer subagent on the current diff. Then use security-auditor on the files touching auth or input
handling. Merge both reports into one table sorted by severity.
```

## 2. Review against house rules

Install `api-design-review` (project 13) and ask: *"Review the new endpoints in src/invoices against our API guidelines."*
The skill loads `guidelines.md` and cites the rule for every finding.

## 3. Headless review in CI

```bash
git diff origin/main...HEAD | claude -p "Review the diff on stdin for bugs, missing tests and security issues. \
Output JSON: {summary, findings:[{file,line,severity,issue,suggestion}]}" \
  --output-format json --model sonnet --max-turns 5 --max-budget-usd 1 \
  --allowedTools "Read" "Grep" "Glob" "Bash(git diff *)"
```

A complete script lives at `04-claude-code/scripts/headless-review.mjs`. For GitHub, `/install-github-app` sets up the
Claude GitHub App and Actions (https://github.com/anthropics/claude-code-action).

## 4. Parallel multi-perspective review

`npm run review:parallel -w 14-claude-subagents` prints one headless command per reviewer (code, security,
migrations). Run them concurrently and merge the JSON outputs.

## 5. Writer/reviewer separation

Never let the session that wrote the code be its only reviewer: use a subagent, a second session, or a CI review.

## Review checklist prompt

```text
Check: (1) correctness incl. edge cases, (2) tests cover changed behaviour, (3) errors handled with typed errors,
(4) input validated at boundaries, (5) no secrets/PII in logs, (6) performance traps (N+1, sync I/O),
(7) backward compatibility (APIs, migrations). Report only real issues with file:line and a fix.
```
