# LangChain Overview

LangChain is an open-source framework of composable components for LLM applications: prompt templates, chat-model
wrappers for many providers, output parsers, document loaders, retrievers, tools and agents. **LangChain.js** is the
TypeScript implementation. **LangGraph** (Part 2) is its sibling library for stateful, cyclic workflows. LangChain
v1's agents are built on top of it.

> **Versions.** This book uses `langchain` 1.6.x, `@langchain/core` 1.5.x, `@langchain/anthropic` 1.6.x and
> `@langchain/langgraph` 1.7.x (verified 2026-12-06). LangChain's APIs evolved a lot between 0.x and 1.x. Many
> online tutorials use removed APIs (`LLMChain`, `ConversationChain`, `initializeAgentExecutor`). Prefer the official v1
> docs and the code in projects 09 and 10.

## Package map

| Package | Contents |
|---|---|
| `@langchain/core` | Core abstractions: messages, prompts, runnables (LCEL), output parsers, retrievers, tools, embeddings, testing fakes |
| `langchain` | High-level APIs: `createAgent`, `tool`, middleware (human-in-the-loop, summarisation, PII redaction, retries, fallbacks), `initChatModel` |
| `@langchain/anthropic` | `ChatAnthropic` for Claude |
| Other providers | `@langchain/openai`, `@langchain/google-genai`, `@langchain/ollama`, … |
| `@langchain/langgraph` | Stateful graphs, checkpoints, interrupts |

## Why (and when) to use it

| Benefit | Cost |
|---|---|
| Uniform interface across model providers | Extra abstraction layers to learn and debug |
| Ready-made integrations (loaders, vector stores) | Fast-moving APIs; version churn |
| Streaming, batching, retries and fallbacks for free | Harder to see the exact request sent |
| Tracing ecosystem (LangSmith) | Lock-in to framework idioms |

Rule of thumb: use LangChain when you benefit from its integrations or provider portability. Use the provider SDK
directly when you need precise control of one provider's features. The last chapter of this book compares the two
approaches.

# Models and Prompts

## Chat models

```ts
import { ChatAnthropic } from "@langchain/anthropic";
const model = new ChatAnthropic({ model: "claude-opus-5-5", maxTokens: 4096 });   // reads ANTHROPIC_API_KEY
const reply = await model.invoke("Explain idempotency keys in two sentences.");
console.log(reply.content);
```

Verified gotchas (2026-12-06):

- **Always pass `model`:** ChatAnthropic's built-in default is an older Sonnet.
- **Don't pass `temperature`, `topP` or `topK`** for current Claude models: the API rejects sampling parameters.
- ChatAnthropic keeps its default `thinking: {type: "disabled"}` off the wire, so Opus 5.5 (which can't disable
  thinking) works with defaults. It throws locally if you explicitly set disabled thinking on such models.

## Messages

`SystemMessage`, `HumanMessage`, `AIMessage` (may carry `tool_calls`) and `ToolMessage` (the result of a tool call),
or plain `{ role, content }` objects.

## Prompt templates

```ts
import { ChatPromptTemplate } from "@langchain/core/prompts";
export const summaryPrompt = ChatPromptTemplate.fromMessages([
  ["system", "You summarise engineering text for a {audience}. Reply in at most {maxWords} words."],
  ["human", "{text}"],
]);
const messages = await summaryPrompt.formatMessages({ audience: "CTO", maxWords: "30", text });
```

`MessagesPlaceholder` inserts a list of messages (e.g. chat history) at a position in the template.

# LCEL: The LangChain Expression Language

Every component (prompt, model, parser, retriever, function) is a **Runnable** with the same interface:

| Method | Purpose |
|---|---|
| `invoke(input)` | One input → one output |
| `batch(inputs)` | Many inputs, concurrently |
| `stream(input)` | Incremental output chunks |
| `pipe(next)` | Compose into a new Runnable |
| `withRetry()`, `withFallbacks()`, `withConfig()` | Reliability and configuration |

```ts
import { StringOutputParser } from "@langchain/core/output_parsers";
const chain = summaryPrompt.pipe(model).pipe(new StringOutputParser());
const summary = await chain.invoke({ audience: "CTO", maxWords: "30", text });
for await (const chunk of await chain.stream({ audience: "CTO", maxWords: "30", text })) process.stdout.write(chunk);
```

## Composition primitives

```mermaid
flowchart LR
  IN[input] --> PAR{{RunnableParallel}}
  PAR --> A[summary branch<br/>prompt → model → parser]
  PAR --> B[stats branch<br/>RunnableLambda]
  PAR --> C[RunnablePassthrough]
  A --> OUT["{ summary, stats, original }"]
  B --> OUT
  C --> OUT
```

```ts
import { RunnableLambda, RunnableParallel, RunnablePassthrough } from "@langchain/core/runnables";
const analysis = RunnableParallel.from({
  summary: RunnableLambda.from((i: { text: string }) => ({ text: i.text, audience: "manager", maxWords: "30" })).pipe(summaryChain(model)),
  stats: RunnableLambda.from((i: { text: string }) => ({ words: i.text.split(/\s+/).length })),
  original: new RunnablePassthrough(),
});
```

- `RunnableSequence.from([...])` is the same as chained `.pipe()` calls.
- `RunnableLambda.from(fn)` turns any function into a Runnable.
- `RunnablePassthrough` forwards its input unchanged (or `.assign()` adds keys).
- A plain object in a sequence (`{ context: ..., question: ... }`) is shorthand for `RunnableParallel`.

# Structured Output

## Portable approach: parser + schema validation

```ts
const incidentExtractor = prompt
  .pipe(model)
  .pipe(new JsonOutputParser())                        // handles ```json fences
  .pipe(RunnableLambda.from((data: unknown) => Incident.parse(data)));   // Zod validation
```

## Provider-native approach

```ts
const structured = model.withStructuredOutput(Incident);   // uses tool calling / native schema support
const incident = await structured.invoke("Checkout card payments failing for 12% of users since 14:05");
```

Prefer `withStructuredOutput` with Claude in production. Keep the parser approach for models without tool support,
and test both with fakes (project 09 tests a schema violation path).

# Retrieval Chains

## Embeddings and retrievers

LangChain defines `Embeddings` (`embedDocuments`, `embedQuery`) and `BaseRetriever` (`_getRelevantDocuments`).
Wrapping your own components in these interfaces lets them plug into any chain:

```ts
export class InMemoryRetriever extends BaseRetriever {
  override lc_namespace = ["ai-engineering-mastery", "retrievers"];
  override async _getRelevantDocuments(query: string): Promise<Document[]> {
    const q = await this.embeddings.embedQuery(query);
    return this.vectors.map((v, i) => ({ i, score: dot(v, q) }))
      .sort((a, b) => b.score - a.score).slice(0, this.k).map(({ i }) => this.docs[i]!);
  }
}
```

Integrations exist for most vector stores (pgvector, Qdrant, Pinecone, …) in provider packages. A custom retriever
over project 07's `VectorStore` keeps you independent of them.

## The LCEL RAG chain

```ts
export function ragChain(retriever: BaseRetriever, model: BaseChatModel) {
  return RunnableSequence.from([
    { context: retriever.pipe(RunnableLambda.from(formatDocs)), question: new RunnablePassthrough() },
    ragPrompt,
    model,
    new StringOutputParser(),
  ]);
}
```

Everything from Book 05 still applies (chunking, hybrid retrieval, reranking, citations, evaluation). LangChain
only provides the plumbing.

# Tools and Agents

## Tools

```ts
import { tool } from "langchain";
export const errorBudget = tool(
  async ({ slo, errorRatePct }) => JSON.stringify({ remainingPct: Math.max(0, 100 - slo - errorRatePct) }),
  {
    name: "error_budget",
    description: "Compute the remaining error budget given an SLO percentage and the current error rate percentage.",
    schema: z.object({ slo: z.number().min(0).max(100), errorRatePct: z.number().min(0) }),
  },
);
```

The Zod schema becomes the tool's JSON Schema *and* validates inputs at runtime. Invalid inputs throw before your
function runs.

## createAgent (LangChain v1)

```ts
import { createAgent } from "langchain";
const agent = createAgent({ model, tools: [lookupService, errorBudget], systemPrompt: "You are an SRE assistant. Use tools for facts." });
const result = await agent.invoke({ messages: [{ role: "user", content: "Who owns payments?" }] });
```

`createAgent` builds a ReAct-style tool loop on LangGraph. v1 adds **middleware** for cross-cutting concerns:
`humanInTheLoopMiddleware` (approve tool calls), `summarizationMiddleware`, `piiRedactionMiddleware`,
`toolRetryMiddleware`, `modelFallbackMiddleware`, `toolCallLimitMiddleware` and Anthropic prompt-caching middleware.

## Testing without a model

`@langchain/core/utils/testing` provides `FakeListChatModel` (scripted replies), and `langchain` exports
`FakeToolCallingModel`, which emits scripted tool calls so you can test the agent loop and tools deterministically:

```ts
const model = new FakeToolCallingModel({ toolCalls: [[{ name: "lookup_service_owner", args: { service: "payments" }, id: "1" }], []] });
const result = await createOpsAgent(model).invoke({ messages: [{ role: "user", content: "Who owns payments?" }] });
```
