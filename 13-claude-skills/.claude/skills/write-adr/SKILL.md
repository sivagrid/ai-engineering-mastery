---
description: Drafts an Architecture Decision Record (ADR) in docs/adr using the team template.
argument-hint: "[decision title]"
disable-model-invocation: true
allowed-tools: Read Glob Write
---

# Write an ADR

Decision to record: **$ARGUMENTS**

1. Find the next ADR number: list `docs/adr/*.md` and increment the highest `NNNN` prefix (start at 0001).
2. Read the template at `${CLAUDE_SKILL_DIR}/templates/adr-template.md`.
3. Ask me (one message, numbered questions) for anything you can't infer: context, options considered, decision drivers.
4. Write `docs/adr/NNNN-<kebab-title>.md` following the template exactly. Status: `Proposed`.
5. Reply with the file path and a three-line summary.

`disable-model-invocation: true` — only a human starts this skill (`/write-adr ...`), because it writes files.
