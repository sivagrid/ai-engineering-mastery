# Claude API Cheat Sheet (TypeScript, @anthropic-ai/sdk 1.x)

```ts
import Anthropic from "@anthropic-ai/sdk";
const client = new Anthropic(); // ANTHROPIC_API_KEY
const res = await client.messages.create({
  model: "claude-opus-5-5", max_tokens: 16000,
  system: "…", output_config: { effort: "low" },        // low|medium|high|xhigh|max
  messages: [{ role: "user", content: "…" }],
});
for (const b of res.content) if (b.type === "text") console.log(b.text);
```

| Need | Use |
|---|---|
| Streaming | `client.messages.stream({...})` + `.on("text")` + `await stream.finalMessage()` |
| Tools | `tools: [{ name, description, input_schema, strict: true }]`; loop while `stop_reason === "tool_use"`; all `tool_result`s in ONE user message |
| Tool loop helper | `client.beta.messages.toolRunner({ tools: [betaZodTool({...})] })` |
| JSON output | `client.messages.parse({ output_config: { format: zodOutputFormat(Schema) } })` → `parsed_output` |
| Caching | `cache_control: { type: "ephemeral" }` on the stable prefix; check `usage.cache_read_input_tokens` |
| Token count | `client.messages.countTokens({ model, messages, system, tools })` |
| Bulk / offline | `client.messages.batches.create({ requests: [{ custom_id, params }] })` (~50% cheaper) |
| Documents | `{ type: "document", source: { type: "base64", media_type: "application/pdf", data }, citations: { enabled: true } }` |

**Current-model rules:** no `temperature`/`top_p`/`top_k`; no assistant prefill; `thinking` is adaptive
(`budget_tokens` → 400); Opus 5.5 can't disable thinking (use `effort`); forced `tool_choice` any/tool → 400 on Opus/Sonnet 5.5.

**Stop reasons:** `end_turn`, `max_tokens` (truncated!), `stop_sequence`, `tool_use`, `pause_turn` (resend), `refusal` (check `stop_details`).

**Errors:** catch `BadRequestError` (fix request), `AuthenticationError`, `RateLimitError`, `APIError` (status). The SDK retries 408/409/429/5xx twice by default (`maxRetries`).

**Models:** `claude-fable-5-2` (hardest) · `claude-opus-5-5` (default) · `claude-sonnet-5-5` (fast) · `claude-haiku-5-5` (cheap/bulk).
