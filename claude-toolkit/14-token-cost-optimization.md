# Token and Cost Optimisation Guide

## Claude Code sessions

| Habit | Effect |
|---|---|
| `/clear` between unrelated tasks | Stops paying for stale context on every turn |
| `/compact <focus>` on long tasks | Summarises history |
| Lean CLAUDE.md (< 200 lines) + path-scoped rules + skills | Less always-loaded context |
| Disable unused MCP servers (`/mcp`) | Tool definitions cost tokens every turn |
| Explore subagent for wide searches | Only summaries enter the main context |
| Model/effort per task (`/model sonnet`, `/effort low`, `opusplan`) | Cheaper routine work |
| `@file` specific files instead of "look at everything" | Targeted reads |
| Watch `/usage` and `/context` | Feedback loop |
| CI: `--max-turns`, `--max-budget-usd` | Hard bounds |

## Claude API

| Lever | How | Typical impact |
|---|---|---|
| Prompt caching | `cache_control` on stable prefix (tools → system → shared docs); volatile content last | Cache reads ~10% of input price |
| Trim input | Better retrieval + reranking; compact history; concise tool outputs | Proportional |
| Batches API | `client.messages.batches.create` for offline work | ~50% cheaper |
| Effort | `output_config: { effort: "low" }` where depth isn't needed | Fewer thinking/output tokens |
| Model routing | Haiku for routing/extraction; Opus for hard reasoning | Large per-call savings |
| Output limits | `max_tokens` + "be concise" instructions | Fewer output tokens |
| Dedupe | Exact cache + request coalescing (project 16) | Removes duplicate calls |
| Count first | `client.messages.countTokens` for budget guards | Prevents surprises |

## Cache audit checklist

- [ ] `usage.cache_read_input_tokens > 0` on repeated requests?
- [ ] No timestamps, UUIDs or per-user data before the last breakpoint?
- [ ] Tool definitions in a deterministic order?
- [ ] Prefix above the model's minimum cacheable length?
- [ ] Same model across calls (caches are per model)?

## Measure

Cost per **successful task**, by route. Project 03 (`estimateCostUsd`) and project 16 (`/v1/usage`, Prometheus token
counters) show how to instrument it. Prices: `docs/references/claude-verified-facts.md` (verified 2026-12-06).
