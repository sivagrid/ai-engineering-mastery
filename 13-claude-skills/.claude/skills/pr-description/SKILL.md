---
description: Writes a pull request title and description from the current branch's changes. Use when the user asks for a PR description, PR summary, or is about to open a pull request.
allowed-tools: Bash(git diff *) Bash(git log *) Bash(git rev-parse *) Read
---

# Pull request description

## Branch changes

!`git log --oneline main..HEAD`

!`git diff --stat main...HEAD`

## Instructions

Write:

1. **Title** — imperative, ≤ 72 characters, ticket id prefix if the branch name contains one (e.g. `ABC-123: ...`).
2. **Summary** — 2–4 sentences: what and why.
3. **Changes** — bullets grouped by area.
4. **Testing** — what was run (look for test files in the diff); say "not tested" honestly if nothing was.
5. **Risks & rollout** — migrations, feature flags, config changes, rollback plan.

Read individual files only when the stat output is not enough to understand a change.
