# Forward Deployed Engineer Cheat Sheet

Full material: Book 13 · [FDE-TRACK.md](../../FDE-TRACK.md) · templates in [docs/fde-templates](../fde-templates/) · capstone C4.

## Engagement arc
`discovery → scoping + success criteria → environment + access → prototype → eval → pilot → production → handoff`
Start the **security review and data-access requests in week one**: they're the longest lead-time items.

## Discovery questions (ask about work, not AI)
Walk me through the last one · where does the time go · what do you look up, where · how do you know it's right ·
how often, how long · what did you try before · what would you do with the time.

## Use-case scoring (1–5 each, veto a 1 on feasibility or verifiability)
Value · Feasibility · Verifiability · Error tolerance · Time to value.

## Success criterion = metric + threshold + measurement + owner
Offline (correctness, citations, abstention, PII = 0) gates the pilot · operational (p95 latency, cost) · business
(handle time vs. baseline) justifies production. Golden set: real questions, 15–25% unanswerable, permission cases,
**frozen holdout split**, versioned in git.

## Platforms (verified 2026-12-09)
| | Claude API | Platform on AWS | Bedrock | Vertex | Foundry |
|---|---|---|---|---|---|
| Core (messages, tools, caching, citations, structured outputs) | ✓ | ✓ | ✓ | ✓ | ✓ |
| `inference_geo` residency · Message Batches · Models API | ✓ | ✓ | ✗ | ✗ | ✗ |
| Files API | ✓ | ✓ | ✗ | ✗ | Anthropic-hosted only |
| Managed Agents | beta | beta | ✗ | ✗ | ✗ |
Model IDs: bare `claude-opus-5-5` on the Claude API, Platform on AWS and Google Cloud (Anthropic managed);
`anthropic.claude-opus-5-5` on Bedrock. Keep the client and model ID in configuration; run the eval on the target platform.

## Privacy and security
Minimise · redact at the boundary · **assert** at egress · ACL filter inside retrieval · log metadata, not text ·
retrieved content is untrusted · data-flow diagram early · answer bank with official sources.

## Pilot
10–30 users in their existing tool · 3–6 weeks · baseline · thumbs + comment on traces · weekly review ·
**go/no-go rule written before it starts**.

## Weekly status
Status colour + why · done (numbers) · next · risks with owner and ask · decisions needed. Never surprise anyone in a steering meeting.

## Handoff
Runbook (deploy, roll back, disable, re-index, rotate credentials, run evals) · dashboards in their tools · evals in
their CI · content owner · decision log · pairing until they ship without you.
