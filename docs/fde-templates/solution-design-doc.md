# Solution Design: <System name>

**Version:** <n> · **Authors:** <names> · **Reviewers:** <platform, security> · **Status:** <draft/approved>

## 1. Summary
<What it does, for whom, and the outcome it targets. Three sentences.>

## 2. Architecture
```mermaid
flowchart LR
  U[User] --> APP[Service]
  APP --> IDX[(Index)]
  APP --> G[Redaction + egress guard]
  G --> M[Model endpoint]
```
<Components and responsibilities.>

## 3. Model platform
| Item | Choice | Reason |
|---|---|---|
| Platform | <Claude API / Claude Platform on AWS / Bedrock / Google Cloud / Foundry> | |
| Model(s) and ID format | <…> | |
| Region / residency | <…> | |
| Required features | <streaming, tools, caching, …> | Checked against the platform table (`docs/references/claude-verified-facts.md`) |

## 4. Data flow and classification
<Each data source: classification, where it is stored, what is sent to the model, redaction applied.>

## 5. Security controls
Authentication · authorisation (permission-aware retrieval) · secrets · encryption · prompt-injection handling ·
output handling · logging and retention · kill switch.

## 6. Reliability and cost
Rate limits and quotas · retries and fallback · caching · cost per request estimate and monthly budget.

## 7. Evaluation
Golden set, metrics, CI gate, online feedback.

## 8. Operations
Deployment path · monitoring and alerts · runbook location · on-call owner.

## 9. Alternatives considered
| Option | Why not |
|---|---|
| | |

## 10. Open questions
| Question | Owner | Due |
|---|---|---|
| | | |
