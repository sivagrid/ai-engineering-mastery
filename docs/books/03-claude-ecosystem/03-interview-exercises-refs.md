# Interview Questions and Answers

**1. Walk me through a Claude tool-use round trip.**
Send `tools` with JSON Schemas. Claude replies with `stop_reason: "tool_use"` and `tool_use` blocks (id, name, input).
Execute them and append the assistant content plus a user message containing a `tool_result` for each
`tool_use_id` (all in one message). Repeat until `end_turn`.

**2. How do you guarantee a tool's input matches its schema?**
Set `strict: true` on the tool with `additionalProperties: false` and `required`. Still validate business rules
yourself before executing.

**3. What replaces `temperature: 0` on current Claude models?**
Nothing directly: sampling parameters are rejected. Use precise instructions, examples, structured outputs or strict
tools for format, and `output_config.effort` for the depth/cost trade-off. Measure consistency with evals.

**4. How does prompt caching work and how do you verify it?**
The processed prefix up to a `cache_control` breakpoint is cached. Requests with a byte-identical prefix read it at
about 10% of the input price. Verify with `usage.cache_read_input_tokens`. Volatile content before the breakpoint,
a model switch or a prefix below the minimum length prevents hits.

**5. When would you use the Batches API?**
For latency-tolerant bulk work (nightly enrichment, evals, backfills). It costs about 50% less and is processed
asynchronously. Results come back in any order, keyed by `custom_id`.

**6. Opus 5.5 vs Sonnet 5.5 vs Haiku 5.5 for a support-ticket router at 2M tickets/month?**
Start by measuring Haiku 5.5 at low effort on an eval set. Routing is a narrow, high-volume task. Escalate only the
categories where Haiku underperforms. Compare cost per correctly routed ticket, not price per token.

**7. Which errors should you retry?**
429, 408/409, 5xx/529 and connection errors, with exponential backoff and `retry-after`. The SDK does this by
default. Never retry 400/401/403/404 unchanged.

**8. How do you stop users waiting 30 seconds for a long answer?**
Stream with `messages.stream()` and forward deltas to the client (SSE). Show progress for tool calls. Consider a
lower effort or a faster model for interactive paths.

**9. What does `stop_reason: "max_tokens"` imply for structured output?**
The JSON is probably truncated and invalid. Raise `max_tokens`, shorten the requested output, or stream, and treat
the result as a failure rather than parsing partial data.

**10. How do you ground answers in documents verifiably?**
Send documents as `document` blocks with `citations: { enabled: true }`. Cited text blocks include `cited_text` and
locations (chars or pages), which you can render as footnotes and verify.

**11. Why use the platform-specific client for Bedrock/Vertex/Foundry?**
Each handles that platform's auth (IAM/ADC/Entra), endpoints and model-ID conventions. A base-URL override on the
first-party client gets these wrong.

**12. What is Claude Desktop's role for developers?**
A local host for MCP servers (tools and data on your machine) and desktop extensions, plus Claude Code sessions. It is
useful for internal tools without building a UI.

# Exercises and Solutions

## Exercise 1 — Model bake-off
Run project 02's eval with `claude-haiku-5-5`, `claude-sonnet-5-5` and `claude-opus-5-5` at `low` effort. Record the
pass rate, tokens and estimated cost (project 03's `estimateCostUsd`).
**Expected insight:** for classification, the cheapest model often matches the others on easy and synonym cases, and
differs on ambiguous ones. Choose per tag, or route hard cases to a stronger model.

## Exercise 2 — Parallel tools
Add `get_forecast` to example 03 and ask "Compare today's weather in Berlin and Paris and tomorrow's forecast."
**Solution:** expect several `tool_use` blocks in one response. Execute them with `Promise.all` and return all
`tool_result`s in one user message, each with its own `tool_use_id`.

## Exercise 3 — Streaming endpoint in NestJS
Expose `GET /chat/stream?q=` that streams Claude's answer via SSE.
**Solution sketch:**

```ts
@Sse("chat/stream")
stream(@Query("q") q: string): Observable<MessageEvent> {
  return new Observable((sub) => {
    const s = this.client.messages.stream({ model: "claude-opus-5-5", max_tokens: 4096, messages: [{ role: "user", content: q }] });
    s.on("text", (t) => sub.next({ data: t }));
    s.finalMessage().then(() => sub.complete(), (e) => sub.error(e));
    return () => s.abort();
  });
}
```

## Exercise 4 — Cache audit
Add a timestamp to the system prompt in example 06 and run it live twice. Explain the result, then move the timestamp
into the user message and confirm that cache reads return.

## Exercise 5 — Budget guard middleware
Write `withBudget(client, maxInputTokens)` that calls `countTokens` first and throws a typed `BudgetExceededError`
before sending oversized prompts. Add a test using project 03's mock.

## Exercise 6 — Refusal handling
Write a wrapper that returns `{ ok: false, reason: "refusal", category }` when `stop_reason === "refusal"`, reading
`stop_details.category` safely (it is null for other stop reasons). Add it to the playground's basic example.

# References

Last verified 2026-12-06.

| Topic | URL |
|---|---|
| Models overview | https://platform.claude.com/docs/en/about-claude/models/overview |
| Pricing | https://platform.claude.com/docs/en/about-claude/pricing |
| Messages API reference | https://platform.claude.com/docs/en/api/messages/create |
| Streaming | https://platform.claude.com/docs/en/build-with-claude/streaming |
| Tool use | https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview |
| Structured outputs | https://platform.claude.com/docs/en/build-with-claude/structured-outputs |
| Prompt caching | https://platform.claude.com/docs/en/build-with-claude/prompt-caching |
| Batch processing | https://platform.claude.com/docs/en/build-with-claude/batch-processing |
| Token counting | https://platform.claude.com/docs/en/build-with-claude/token-counting |
| Vision | https://platform.claude.com/docs/en/build-with-claude/vision |
| PDF support | https://platform.claude.com/docs/en/build-with-claude/pdf-support |
| Files API | https://platform.claude.com/docs/en/build-with-claude/files |
| Effort | https://platform.claude.com/docs/en/build-with-claude/effort |
| Adaptive thinking | https://platform.claude.com/docs/en/build-with-claude/adaptive-thinking |
| Errors | https://platform.claude.com/docs/en/api/errors |
| Rate limits | https://platform.claude.com/docs/en/api/rate-limits |
| Amazon Bedrock | https://platform.claude.com/docs/en/build-with-claude/claude-in-amazon-bedrock |
| TypeScript SDK | https://github.com/anthropics/anthropic-sdk-typescript |
| Claude plans | https://claude.com/pricing |
| MCP quickstart for Claude Desktop users | https://modelcontextprotocol.io/quickstart/user |
