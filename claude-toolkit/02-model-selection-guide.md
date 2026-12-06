# Claude Model Selection Guide

> Model IDs and prices from the cached Claude API table, verified **2026-12-06**. Re-check
> https://platform.claude.com/docs/en/about-claude/models/overview and the pricing page before deciding.

| Model | API ID | Claude Code alias | $/MTok in / out | Use for |
|---|---|---|---|---|
| Claude Fable 5.2 | `claude-fable-5-2` | `fable` (select explicitly) | 8 / 40 | Hardest reasoning, long-horizon agents, when Opus measurably falls short |
| Claude Opus 5.5 | `claude-opus-5-5` | `opus` / `default` | 4 / 20 | Default: complex coding, agents, architecture, analysis |
| Claude Sonnet 5.5 | `claude-sonnet-5-5` | `sonnet` | 2 / 10 | Fast everyday coding, reviewers, interactive chat |
| Claude Haiku 5.5 | `claude-haiku-5-5` | `haiku` | 0.10 / 0.50 (≤100K prompt) | Classification, extraction, routing, sub-agents, bulk |

All have 1M-token context windows (Haiku 4.5: 200K). Use exact IDs (no date suffixes).

## Decision steps

1. **Start with the default** (Opus 5.5) to establish a quality bar on your eval set.
2. **Tune effort before switching models:** try `low`/`medium` on Opus first. Effort controls depth and cost within one
   model, and you keep a single prompt cache. Opus 5.5 defaults to `medium`.
3. **Try a smaller model per route** (Sonnet for interactive, Haiku for bulk/routing) and compare **cost per successful task**.
4. **Mix models by role:** planner/reviewer on Opus, workers on Haiku/Sonnet, docs on Haiku.
5. **Escalate to Fable** only for tasks that fail on Opus at high effort.

## Effort guide

| Effort | Typical routes |
|---|---|
| `low` | Chat replies, classification, extraction, simple sub-agents |
| `medium` | General work (Opus 5.5 / Haiku 5.5 default) |
| `high` | Intelligence-sensitive tasks, long agent runs |
| `xhigh` | Hard coding/agentic tasks with measured gains |
| `max` | Ceiling measurement; correctness over cost |

## API behaviour notes (current models)

- Thinking is **adaptive**; `budget_tokens` is rejected; on Opus 5.5 thinking cannot be disabled (use effort).
- `temperature`, `top_p` and `top_k` are rejected. Steer with instructions, examples and structured outputs.
- Assistant prefill is not supported. Use structured outputs (`output_config.format`).
- Forced `tool_choice` (`any`/`tool`) returns 400 on Opus 5.5 / Sonnet 5.5. Use `auto` + `strict: true` + instructions.

## Claude Code

`/model opus|sonnet|haiku|fable|opusplan`, `--model`, `ANTHROPIC_MODEL`, or `"model"` in settings. Subagents set
`model:` per role. Pin alias targets with `ANTHROPIC_DEFAULT_OPUS_MODEL` (and the SONNET/HAIKU/FABLE variants).
