# 03 · Claude Playground — The Claude API in TypeScript

> Companion to **Book 03: Claude Ecosystem — Web, Desktop, Models and API**.

## Problem statement

You want hands-on fluency with the Claude Messages API: requests, streaming, tool use, structured outputs, caching,
token counting, documents with citations and error handling. But you don't want to pay for every experiment or
depend on network access. This project contains nine focused, runnable examples that use the **official SDK**.
By default they run against an in-process fake API plugged into the SDK's `fetch` option. Flip one environment
variable to run the identical code against real Claude.

## Learning objectives

1. Make basic, streaming and multi-turn requests with `@anthropic-ai/sdk` and read `stop_reason` and `usage` correctly.
2. Implement a manual tool-use loop and use the SDK's Tool Runner with Zod-typed tools.
3. Get schema-valid JSON with native structured outputs (`messages.parse` + `zodOutputFormat`).
4. Cut cost with prompt caching and measure it via `cache_*_input_tokens`.
5. Count tokens before sending and estimate cost per model.
6. Ground answers in documents with citations.
7. Handle typed errors; understand which errors the SDK retries automatically.
8. Know which legacy parameters current models reject (`temperature`, `budget_tokens`) and what replaces them.

## Architecture

```mermaid
flowchart LR
  EX[examples/01..09] --> SDK[@anthropic-ai/sdk<br/>real client code]
  SDK -->|LLM_PROVIDER=anthropic| API[(api.anthropic.com)]
  SDK -->|default: custom fetch| MOCK[mock/mock-api.ts<br/>validates requests · SSE streaming<br/>tool_use · JSON schema · caching · errors]
  EX --> PRICE[lib/pricing.ts<br/>cost estimates]
  TEST[test/examples.test.ts] --> EX
  TEST --> MOCK
```

The mock reproduces real **validation rules** of current models: `max_tokens` is required, `temperature`/`top_p`/`top_k`
are rejected, and `thinking.budget_tokens` is rejected. It also reproduces the **wire formats**: JSON messages, SSE
event sequences, error envelopes and `retry-after`. Its **answers** are canned or heuristic.

## Technology stack

| Package | Version (verified 2026-12-06) |
|---|---|
| `@anthropic-ai/sdk` | 1.17.x |
| `zod` | 4.x |
| TypeScript / Vitest / tsx | 6.x / 5.x / 4.x |

## Folder structure

```
03-claude-playground/
├── src/
│   ├── examples/
│   │   ├── 01-basic-message.ts        # system prompt, effort, stop_reason, usage
│   │   ├── 02-streaming.ts            # messages.stream(), text events, finalMessage()
│   │   ├── 03-tool-use.ts             # manual agentic loop, strict tool schema, is_error
│   │   ├── 04-tool-runner.ts          # beta toolRunner + betaZodTool
│   │   ├── 05-structured-output.ts    # messages.parse + zodOutputFormat
│   │   ├── 06-prompt-caching.ts       # cache_control breakpoints, cost comparison
│   │   ├── 07-token-counting.ts       # countTokens + budget guard
│   │   ├── 08-documents-citations.ts  # document blocks with citations
│   │   └── 09-errors-retries.ts       # typed errors, rejected legacy params
│   ├── lib/client.ts                  # createClient(): real or mock, same code
│   ├── lib/pricing.ts                 # $/MTok table + estimateCostUsd
│   ├── mock/mock-api.ts               # in-process fake Messages API
│   └── run.ts                         # CLI runner
└── test/examples.test.ts              # 15 tests
```

## Environment configuration

| Variable | Default | Notes |
|---|---|---|
| `LLM_PROVIDER` | `mock` | `anthropic` for real calls |
| `ANTHROPIC_API_KEY` | — | Required for `anthropic`; never commit it |
| `ANTHROPIC_MODEL` | `claude-opus-5-5` | Try `claude-haiku-5-5` (cheapest) or `claude-sonnet-5-5` |

## Installation & running

```bash
npm install
npm test
npm run example -- 03        # run one example
npm run examples:all         # run all nine
# real API (costs a few cents):
#   PowerShell:  $env:LLM_PROVIDER="anthropic"; $env:ANTHROPIC_API_KEY="sk-ant-..."; npm run examples:all
#   bash:        LLM_PROVIDER=anthropic ANTHROPIC_API_KEY=sk-ant-... npm run examples:all
```

## Example output (offline)

```
=== 03-tool-use =======================================
tool: get_weather({"location":"Berlin","unit":"celsius"}) -> {"location":"Berlin","temperature":7,...}
Answer: Based on the tool results: {...}

=== 06-prompt-caching =================================
What must every service expose?
  cache write: 6556  cache read: 0  uncached input: 1  est. cost $0.03318
What format should logs use?
  cache write: 0  cache read: 6555  uncached input: 1  est. cost $0.00301

=== 09-errors-retries =================================
temperature: 400 bad request — temperature: is not supported for this model...
budget_tokens: 400 bad request — thinking.budget_tokens is not supported...
adaptive: ok
```

With the real API, the text answers are genuine model output; usage numbers and cache behaviour come from Anthropic.
Prompt caching only activates above a model-dependent minimum prefix length (see Book 03).

## Example request (what the SDK sends for example 03)

```json
{
  "model": "claude-opus-5-5",
  "max_tokens": 4096,
  "tools": [{ "name": "get_weather", "strict": true, "input_schema": { "type": "object", "properties": { "location": {"type":"string"}, "unit": {"type":"string","enum":["celsius","fahrenheit"]} }, "required": ["location","unit"], "additionalProperties": false } }],
  "messages": [{ "role": "user", "content": "What's the weather in Berlin right now, in celsius?" }]
}
```

Response (abridged): `stop_reason: "tool_use"`, `content: [{type:"text"...}, {type:"tool_use", id:"toolu_...", name:"get_weather", input:{location:"Berlin", unit:"celsius"}}]`.

## Key design decisions

- **Mock at the transport layer, not the SDK layer.** Tests exercise real SDK serialisation, streaming parsers,
  retries and helpers, which catches far more than mocking `client.messages.create` would.
- **Each example exports `run(client)`**, so tests and the CLI share code, and the client is injected (testable).
- **Strict tool schemas** (`strict: true`, `additionalProperties: false`) and **typed error chains** are used by default,
  as the current SDK guidance recommends.

## Troubleshooting

| Problem | Fix |
|---|---|
| `400 temperature: is not supported` | Remove `temperature`/`top_p`/`top_k`; steer with instructions or `output_config.effort` |
| `400 thinking.budget_tokens` | Use `thinking: { type: "adaptive" }` and `output_config.effort` |
| `401` / `AuthenticationError` | Wrong or missing key; check workspace and key permissions |
| `429` even with retries | Lower concurrency; check rate-limit headers; use Batches for bulk work |
| `cache_read_input_tokens` always 0 (live) | Prefix below the minimum cacheable length, or something volatile (timestamp, UUID) before the breakpoint |
| `parsed_output` is null | Check `stop_reason` (e.g. `max_tokens` truncation or `refusal`) |

## Exercises

1. Add a second tool (`get_forecast`) and ask a question that needs both. Make sure parallel tool calls are answered
   in **one** user message.
2. Stream example 03: switch to `messages.stream()` inside the loop and print text as it arrives.
3. Add a `Ticket` schema to example 05 and extract from three different emails; compare with project 02's repair loop.
4. In example 06, put `new Date().toISOString()` at the start of the system prompt and observe (live) that caching
   stops working. Explain why.
5. Extend the mock with a `/v1/messages/batches` route and write a batch example (Book 03 describes the API).
6. Add a cost report to `run.ts` that sums `estimateCostUsd` across all examples.
