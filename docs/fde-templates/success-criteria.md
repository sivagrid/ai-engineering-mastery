# Success Criteria: <Use case>

> Each criterion: metric, threshold, how it's measured, owner. Agree before building. C4 reads the same structure
> from `engagement/success-criteria.json` and checks eval results against it.

| # | Metric | Type | Threshold | Measured how | Owner |
|---|---|---|---|---|---|
| 1 | Answer correctness | Offline | ≥ <85>% | SME golden set, <n> questions, rubric | <SME lead> |
| 2 | Citation accuracy | Offline | ≥ <90>% | Expected source ids | <FDE> |
| 3 | Abstention on unanswerable / restricted questions | Offline | ≥ <80>% | Unanswerable + permission cases in golden set | <FDE> |
| 4 | PII sent to model | Offline + runtime | 0 | Egress guard + audit log | <Security> |
| 5 | p95 latency | Operational | < <4> s | Pilot telemetry | <Platform> |
| 6 | <Business metric, e.g. handle time> | Business | <−20>% vs. baseline | <System of record, window> | <Sponsor> |

## Golden set
- Location: <repo path> · Version: <tag> · Size: <n> (<x>% unanswerable, <y> permission cases)
- Hidden test split: <n> questions, not used for prompt iteration
- SME reviewers: <names>

## Go / no-go rule
<"If criteria 1–4 pass, pilot satisfaction ≥ 70% and criterion 6 improves ≥ 10%, proceed to rollout.">
