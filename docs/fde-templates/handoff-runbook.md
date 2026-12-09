# Handoff Runbook: <System name>

> C4 generates a filled-in version: `npm run report` → `runs/handoff-runbook.md`.

## Ownership
| Area | Owning team | Contact |
|---|---|---|
| Service and on-call | | |
| Content (documents in the index) | | |
| Evals and golden set | | |
| Model platform account and budget | | |

## Architecture
<Diagram and component list; link to the solution design.>

## Operations
| Task | How |
|---|---|
| Deploy | <command / pipeline> |
| Roll back | <command / pipeline> |
| Disable the feature | <flag / kill switch> |
| Re-index after content changes | <command; schedule> |
| Rotate credentials | <steps> |
| Run evals | <command; where reports go> |
| Change prompt or model | <PR + eval gate; who approves> |

## Monitoring and alerts
| Signal | Threshold | Action |
|---|---|---|
| Error rate | | |
| p95 latency | | |
| Cost (daily) | | |
| Thumbs-down rate | | |
| Egress guard blocks | any | Investigate as a security event |

## Known limitations and roadmap
- <…>

## Decision log
<Link; key decisions and reasons, so safety controls aren't "simplified" away.>
