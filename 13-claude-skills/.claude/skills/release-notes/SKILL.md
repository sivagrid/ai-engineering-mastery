---
description: Writes user-facing release notes from recent git history. Use when the user asks for release notes, a changelog entry, or "what shipped".
argument-hint: "[since-ref, e.g. v1.4.0]"
allowed-tools: Read Bash(git log *) Bash(git describe *)
---

# Release notes

## Recent commits

!`git log --oneline --no-merges -30`

## Instructions

Using the commits above (or `git log $ARGUMENTS..HEAD --oneline` if a ref was given):

1. Group changes under **Features**, **Fixes**, **Performance**, **Internal** (omit Internal from user-facing notes unless asked).
2. Rewrite each item for users: what changed and why it matters. No commit hashes, no ticket ids.
3. Call out breaking changes first, in a **⚠ Breaking changes** section with migration steps.
4. Keep it under 250 words unless the user asks for more.
