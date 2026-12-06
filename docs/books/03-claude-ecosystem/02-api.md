# The Messages API in TypeScript

Everything on the Claude API goes through one endpoint: `POST /v1/messages`. Tools, structured outputs, documents,
images, caching and thinking are all *features of this endpoint*, not separate APIs.

## Setup

```bash
npm install @anthropic-ai/sdk     # v1.17.0 at time of writing
```

```ts
import Anthropic from "@anthropic-ai/sdk";
const client = new Anthropic();   // reads ANTHROPIC_API_KEY (or an `ant auth login` profile)
```

Never hard-code keys. Load them from the environment (Node 22+: `process.loadEnvFile()`), and keep `.env` in `.gitignore`.

## The request

```ts
const response = await client.messages.create({
  model: "claude-opus-5-5",
  max_tokens: 16000,                         // required; the hard cap on output tokens
  system: "You are a concise senior TypeScript reviewer.",
  output_config: { effort: "low" },          // depth/cost trade-off
  messages: [
    { role: "user", content: "When should I use `unknown` instead of `any`?" },
  ],
});
```

| Field | Notes |
|---|---|
| `model` | Exact model ID |
| `max_tokens` | Required. Use ~16k for non-streaming; larger values need streaming to avoid HTTP timeouts |
| `system` | String or array of text blocks (arrays enable cache breakpoints) |
| `messages` | Alternating conversation; the first must be `user`. Content is a string or an array of blocks |
| `output_config` | `effort` and/or `format` (structured outputs) |
| `tools`, `tool_choice` | Tool definitions (chapter "Tool Use") |
| `stop_sequences` | Strings that end generation |
| `thinking` | `{ type: "adaptive" }` on current models (the default on Opus 5.5) |

**Not accepted on current models:** `temperature`, `top_p`, `top_k` (400 error) and assistant-message prefill. Steer
with instructions, examples, structured outputs and effort instead.

## The response

```ts
for (const block of response.content) {      // content is a discriminated union
  if (block.type === "text") console.log(block.text);
}
console.log(response.stop_reason);           // end_turn | max_tokens | stop_sequence | tool_use | pause_turn | refusal
console.log(response.usage);                 // input_tokens, output_tokens, cache_creation_input_tokens, cache_read_input_tokens
```

Always branch on `stop_reason` before trusting `content`:

| `stop_reason` | Meaning | Action |
|---|---|---|
| `end_turn` | Finished naturally | Use the output |
| `max_tokens` | Hit your cap | Output is truncated: raise `max_tokens` or stream |
| `stop_sequence` | Hit a stop string | Expected if you set one |
| `tool_use` | Wants to call tools | Execute and send `tool_result`s back |
| `pause_turn` | Long server-tool turn paused | Append the content and resend to continue |
| `refusal` | Declined for safety reasons | Don't parse content; inspect `stop_details` |

## Multi-turn conversations

The API is stateless: send the whole history each time, typed as `Anthropic.MessageParam[]`. Use the SDK's types
(`Anthropic.MessageParam`, `Anthropic.Tool`, `Anthropic.Message`) rather than redefining them.

```ts
const history: Anthropic.MessageParam[] = [];
async function chat(userText: string) {
  history.push({ role: "user", content: userText });
  const res = await client.messages.create({ model: "claude-opus-5-5", max_tokens: 16000, messages: history });
  history.push({ role: "assistant", content: res.content });   // keep full content blocks, not just text
  return res;
}
```

For very long conversations, use server-side **compaction** (beta) or summarise history yourself (Book 02, Context
Engineering).

# Streaming

Streaming returns server-sent events as tokens are generated. Users see output immediately, and long generations
avoid HTTP timeouts.

```ts
const stream = client.messages.stream({
  model: "claude-opus-5-5",
  max_tokens: 64000,
  messages: [{ role: "user", content: "Explain server-sent events in one paragraph." }],
});
stream.on("text", (delta) => process.stdout.write(delta));
const final = await stream.finalMessage();   // assembled Message with usage and stop_reason
```

Event sequence: `message_start` → (`content_block_start` → `content_block_delta`* → `content_block_stop`)* →
`message_delta` (stop reason, final usage) → `message_stop`. Project 03's mock emits exactly this sequence.

Rules:

- Use `finalMessage()` rather than reassembling events by hand.
- Stream whenever `max_tokens` is large or latency is user-visible.
- In a web backend, forward deltas to the browser via SSE or WebSockets. In NestJS, an `@Sse()` endpoint returning
  an `Observable<MessageEvent>` works well.

# Tool Use

Tool use (function calling) lets Claude request actions you implement: query a database, call an API, run a search.

```mermaid
sequenceDiagram
  participant App
  participant Claude
  participant Tool as Your function
  App->>Claude: messages + tools (JSON Schema)
  Claude-->>App: stop_reason=tool_use, tool_use{id,name,input}
  App->>Tool: execute(input)
  Tool-->>App: result
  App->>Claude: messages + assistant turn + user[tool_result{tool_use_id}]
  Claude-->>App: stop_reason=end_turn, final answer
```

## Defining tools

```ts
const tools: Anthropic.Tool[] = [{
  name: "get_weather",
  description: "Get the current weather for a city. Use when the user asks about weather conditions.",
  strict: true,                                // guarantee inputs match the schema
  input_schema: {
    type: "object",
    properties: {
      location: { type: "string", description: "City name, e.g. 'Berlin'" },
      unit: { type: "string", enum: ["celsius", "fahrenheit"] },
    },
    required: ["location", "unit"],
    additionalProperties: false,
  },
}];
```

Tool-design guidance (more in Book 09): clear names, descriptions that say *when* to use the tool, few
well-chosen parameters, enums over free text, and informative error messages.

## The loop

```ts
const messages: Anthropic.MessageParam[] = [{ role: "user", content: question }];
while (true) {
  const res = await client.messages.create({ model: "claude-opus-5-5", max_tokens: 16000, tools, messages });
  messages.push({ role: "assistant", content: res.content });
  if (res.stop_reason !== "tool_use") break;
  const results: Anthropic.ToolResultBlockParam[] = [];
  for (const block of res.content) {
    if (block.type !== "tool_use") continue;
    const { content, isError } = await executeTool(block.name, block.input);
    results.push({ type: "tool_result", tool_use_id: block.id, content, is_error: isError });
  }
  messages.push({ role: "user", content: results });   // ALL results in ONE message
}
```

Important details:

- **Parallel tool use** is on by default: one response can contain several `tool_use` blocks. Run them concurrently
  and return *all* results in a single user message. Splitting them teaches the model to stop calling tools in parallel.
- **Errors:** return `is_error: true` with a useful message rather than dropping the result.
- **Forced tool choice** (`tool_choice: {type: "any"}` or a named tool) returns 400 on Opus 5.5 / Sonnet 5.5. Use
  `auto` plus an instruction, `strict: true`, or structured outputs.
- **Parse inputs as JSON objects**, never by string-matching the serialised input.

## The Tool Runner (SDK helper, beta)

```ts
import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
const calculator = betaZodTool({
  name: "calculator",
  description: "Evaluate a basic arithmetic expression.",
  inputSchema: z.object({ expression: z.string() }),
  run: async ({ expression }) => String(safeEval(expression)),
});
const final = await client.beta.messages.toolRunner({
  model: "claude-opus-5-5", max_tokens: 16000, tools: [calculator],
  messages: [{ role: "user", content: "What is (1234 + 5678) * 3?" }],
});
```

The runner loops until Claude stops calling tools and validates inputs with Zod. Use the manual loop when you need
full control.

## Server tools and MCP

Anthropic also hosts **server tools** that run on its infrastructure, such as web search (`web_search_20260209`), web
fetch and code execution. You declare them in `tools` and results come back in the same response. The **MCP
connector** lets the API call a remote MCP server directly. It needs both `mcp_servers: [{type:"url", url, name}]` and
`tools: [{type:"mcp_toolset", mcp_server_name}]` with the `mcp-client-2025-11-20` beta (Book 08).

# Structured Outputs, Vision, PDFs and Citations

## Structured outputs

```ts
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
const BugReport = z.object({
  title: z.string(),
  severity: z.enum(["low", "medium", "high", "critical"]),
  steps_to_reproduce: z.array(z.string()),
});
const res = await client.messages.parse({
  model: "claude-opus-5-5", max_tokens: 16000,
  messages: [{ role: "user", content: "Turn this into a bug report: ..." }],
  output_config: { format: zodOutputFormat(BugReport) },
});
const report = res.parsed_output;   // typed; null if parsing failed — check stop_reason
```

Use `output_config.format` (the older `output_format` parameter is deprecated). Structured outputs are incompatible
with citations.

## Images

```ts
content: [
  { type: "image", source: { type: "base64", media_type: "image/png", data: base64 } },  // or { type: "url", url }
  { type: "text", text: "What error is shown in this screenshot?" },
]
```

## PDFs and documents

```ts
content: [
  { type: "document", source: { type: "base64", media_type: "application/pdf", data: pdfBase64 },
    title: "Architecture spec", citations: { enabled: true } },
  { type: "text", text: "Summarise the security requirements with citations." },
]
```

Limits: 32 MB per request, and up to 600 pages for current 1M-context models. Put documents **before** the question.
For repeated use, upload once with the **Files API** (`client.files.upload(...)`) and reference `{ type: "file", file_id }`.

## Citations

With `citations: { enabled: true }` on document blocks, the response splits into text blocks, and cited blocks carry
`citations` with `cited_text` and a location: character ranges for plain text, pages for PDFs, block indexes for
custom content. This is native, verifiable grounding for RAG (Book 05).

# Prompt Caching, Batches, Token Counting and Cost

## Prompt caching

Caching stores the processed prefix of a prompt so later requests with the **identical prefix** skip reprocessing.
Cache reads cost about 10% of the input price, and cache writes about 1.25× (5-minute TTL; a 1-hour TTL is available
at a higher write price).

```ts
system: [
  { type: "text", text: "You answer questions using the engineering handbook." },
  { type: "text", text: handbook, cache_control: { type: "ephemeral" } },   // breakpoint
],
messages: [{ role: "user", content: question }],                            // volatile part after it
```

Or use top-level automatic caching: `cache_control: { type: "ephemeral" }` on the request.

Rules:

- It is a **prefix match** in the order `tools` → `system` → `messages`. Any byte change before the breakpoint
  invalidates everything after it.
- Keep stable content first. Timestamps, request IDs and per-user data go after the last breakpoint.
- There is a model-dependent minimum cacheable length (512–4,096 tokens); shorter prefixes silently don't cache.
- At most 4 breakpoints per request.
- Verify with `usage.cache_read_input_tokens`. If it stays 0 across identical requests, something in the prefix is changing.
- Switching models invalidates the cache (caches are per model).

## Message Batches

For non-urgent bulk work (nightly classification, eval runs), batches process asynchronously at about 50% of the cost:

```ts
const batch = await client.messages.batches.create({
  requests: tickets.map((t) => ({
    custom_id: t.id,
    params: { model: "claude-haiku-5-5", max_tokens: 256, messages: [{ role: "user", content: prompt(t) }] },
  })),
});
// poll client.messages.batches.retrieve(batch.id) until processing_status === "ended"
for await (const result of await client.messages.batches.results(batch.id)) {
  if (result.result.type === "succeeded") save(result.custom_id, result.result.message);
}
```

Results arrive in any order, so key them by `custom_id`.

## Token counting

```ts
const { input_tokens } = await client.messages.countTokens({ model: "claude-opus-5-5", system, messages, tools });
```

It is free and exact for the given model. Use it for budget guards and cost estimates. Don't estimate with another
vendor's tokenizer.

## Cost model and levers

```
cost = input × in_price + cache_writes × 1.25 × in_price + cache_reads × 0.1 × in_price + output × out_price
```

Levers in order: (1) prompt caching, (2) trimming input (retrieve, don't stuff), (3) batches for offline work,
(4) a lower effort level, (5) a smaller model for sub-tasks, (6) shorter outputs (`max_tokens`, instructions).
`claude-toolkit/14-token-cost-optimization.md` turns this into a checklist.

# Errors, Rate Limits and Reliability

## Typed errors

```ts
try {
  await client.messages.create(params);
} catch (error) {
  if (error instanceof Anthropic.BadRequestError) { /* 400: fix the request; don't retry */ }
  else if (error instanceof Anthropic.AuthenticationError) { /* 401: key problem */ }
  else if (error instanceof Anthropic.PermissionDeniedError) { /* 403 */ }
  else if (error instanceof Anthropic.NotFoundError) { /* 404: model ID? */ }
  else if (error instanceof Anthropic.RateLimitError) { /* 429: back off */ }
  else if (error instanceof Anthropic.APIError) { /* other status, incl. 5xx/529 overloaded */ }
  else throw error;
}
```

Catch from most to least specific, and never string-match error messages.

## Built-in retries and timeouts

The SDK retries 408, 409, 429, 5xx and connection errors **twice by default** with exponential backoff, and honours
`retry-after` and `x-should-retry`. Configure it:

```ts
const client = new Anthropic({ maxRetries: 4, timeout: 60_000 });          // TypeScript timeout is in ms
await client.messages.create(params, { timeout: 5_000, maxRetries: 0 });    // per request
```

Wall-clock time can reach `timeout × (maxRetries + 1)`. Set it with your user-facing SLA in mind.

## Production reliability checklist

- [ ] Stream long outputs; set `max_tokens` deliberately.
- [ ] Handle every `stop_reason`, including `refusal` and `max_tokens`.
- [ ] Bound concurrency (a semaphore or queue) to stay under rate limits.
- [ ] Use a circuit breaker and a fallback (cached answer, smaller model, graceful message) for outages (Book 11).
- [ ] Log request IDs (the `request-id` response header) and usage for every call.
- [ ] Set budgets with `countTokens` before expensive calls.
- [ ] Keep prompts and model IDs in configuration so you can roll back.

# Cloud Platforms

The same models are available through major clouds. Use each platform's dedicated client, not the first-party client
with a changed base URL:

| Platform | TypeScript client | Notes |
|---|---|---|
| Amazon Bedrock | `AnthropicBedrockMantle` from `@anthropic-ai/bedrock-sdk` | Model IDs prefixed `anthropic.`; AWS IAM auth; region required |
| Google Cloud Vertex AI | `AnthropicVertex` from `@anthropic-ai/vertex-sdk` | GCP ADC auth; `projectId` + `region` (`global` recommended) |
| Microsoft Foundry | `AnthropicFoundry` from `@anthropic-ai/foundry-sdk` | Billed through Azure Marketplace |

Feature availability differs by platform (some betas, server tools and Managed Agents are first-party only). Check
the platform availability docs before depending on a feature.

## Key takeaways

- One endpoint, many features; type everything with SDK types; branch on `stop_reason`.
- Stream long outputs; use strict tools and structured outputs for reliability.
- Cache stable prefixes, batch offline work, count tokens, and rely on the SDK's typed errors and retries.
