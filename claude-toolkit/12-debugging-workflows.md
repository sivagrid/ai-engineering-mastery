# Debugging Workflows

## The loop

```mermaid
flowchart LR
  R[Reproduce<br/>exact command + output] --> H[Hypothesise<br/>2–4 ranked causes] --> E[Experiment<br/>cheapest discriminating test] --> F[Fix root cause<br/>smallest change] --> V[Verify<br/>rerun + regression test]
  E -->|refuted| H
```

## Prompts

**Start:**

```text
This fails: `npm test -- orders` → <paste output>.
Don't change code yet. Reproduce it, then give me 2–4 hypotheses ranked by likelihood with evidence.
```

**Narrow:**

```text
Add the minimal temporary logging or a focused failing test to confirm hypothesis #1. Show me the result.
```

**Fix:**

```text
Fix the root cause with the smallest change. Keep the failing test as a regression test. Remove temporary logging.
Run the related suite and the typecheck.
```

## Delegate noisy investigations

"Use the **debugger** subagent on this failure" keeps stack traces and exploratory reads out of your main context.

## Tactics by symptom

| Symptom | Ask Claude to |
|---|---|
| Flaky test | Run it 20× in a loop (e.g. `for i in $(seq 20); do npx vitest run file || break; done`), capture failures, look for time, order or shared state |
| Works locally, fails in CI | Compare Node versions, env vars, timezones, file-path case sensitivity; reproduce in a container |
| Performance regression | Bisect with `git bisect run <bench script>`; profile the hot path |
| Production error | Paste the trace + request id; correlate logs; write a reproduction test from the payload |
| "It just stopped working" | `git log -p` since the last good state; `git bisect` |

## Rewind safely

`/rewind` returns the conversation and/or code to an earlier checkpoint when an approach goes sideways. Commit
working states often so experiments are cheap.
