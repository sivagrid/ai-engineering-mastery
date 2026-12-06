---
description: Reviews REST/HTTP API designs (controllers, OpenAPI specs, route handlers) against the team's API guidelines. Use when the user adds or changes an endpoint, asks for an API review, or shares an OpenAPI file.
when_to_use: New endpoints, breaking-change questions, pagination/error-format questions.
allowed-tools: Read Grep Glob
---

# API design review

Review the API change the user points to (or the current diff if none is given).

1. Identify every endpoint touched: method, path, request/response shapes, status codes.
2. Check each against [guidelines.md](guidelines.md). Read it before reviewing.
3. Report findings as a table: `Endpoint | Rule | Severity (blocker/major/minor) | Finding | Suggested fix`.
4. End with a one-line verdict: "Ready", "Ready with minor fixes", or "Changes required".

Rules of engagement:
- Cite the guideline section for every finding.
- Do not report style nits that the guidelines don't cover.
- If the change is breaking, say so explicitly and propose a versioning approach.
