# 09 · LangChain.js — Composable LLM Building Blocks

> Companion to **Book 07, Part 1 (LangChain)**. APIs verified against installed packages on 2026-12-06:
> `langchain` 1.6.x, `@langchain/core` 1.5.x, `@langchain/anthropic` 1.6.x.

## Problem statement

You keep writing the same glue: prompt templates, model calls, output parsing, retrieval, tool loops. LangChain
packages these as interchangeable **Runnables** with a uniform `invoke / batch / stream` interface. This project
shows each building block in small, tested pieces that run **offline with LangChain's fake models**, plus a switch
to use Claude.

## Learning objectives

1. Build chat prompts with `ChatPromptTemplate` and compose chains with LCEL (`.pipe`, `RunnableSequence`,
   `RunnableParallel`, `RunnableLambda`, `RunnablePassthrough`).
2. Use `invoke`, `batch` and `stream` on any chain.
3. Parse and validate structured output (JSON parser + Zod), and know when to use `withStructuredOutput`.
4. Implement a custom `Embeddings` and `BaseRetriever` and build the classic LCEL RAG chain.
5. Define tools with `tool()` + Zod and run a tool-calling agent with v1's `createAgent`.
6. Test LangChain code deterministically with `FakeListChatModel` and `FakeToolCallingModel`.

## Architecture

```mermaid
flowchart LR
  subgraph LCEL chain
    P[ChatPromptTemplate] --> M[Chat model<br/>Fake / ChatAnthropic] --> O[Output parser<br/>String / JSON + Zod]
  end
  subgraph RAG chain
    Q[question] --> PAR{{"{context, question}"}}
    R[InMemoryRetriever<br/>HashingEmbeddings] --> F[formatDocs] --> PAR
    PAR --> P2[RAG prompt] --> M2[model] --> S[string]
  end
  subgraph Agent
    U[user] --> A[createAgent] --> T1[lookup_service_owner]
    A --> T2[error_budget]
  end
```

## Technology stack

`langchain` (createAgent, tool), `@langchain/core` (prompts, runnables, parsers, retrievers, testing fakes),
`@langchain/anthropic` (ChatAnthropic), Zod 4, Vitest.

## Folder structure

```
09-langchain/
├── src/model.ts            # createChatModel(): FakeListChatModel or ChatAnthropic
├── src/chains/basic.ts     # summaryChain, analysisChain (RunnableParallel)
├── src/chains/structured.ts# incidentExtractor (JSON parser + Zod)
├── src/retrieval.ts        # HashingEmbeddings, InMemoryRetriever, ragChain
├── src/agent.ts            # tools + createOpsAgent
├── src/demo.ts
└── test/langchain.test.ts  # 12 tests
```

## Environment configuration

`LLM_PROVIDER=mock` (default) or `anthropic` with `ANTHROPIC_API_KEY` and `ANTHROPIC_MODEL` (default `claude-opus-5-5`).

## Installation & running

```bash
npm install
npm test
npm run demo
```

## Example output (offline)

```
2) Structured extraction: { service: 'checkout', severity: 'SEV2', summary: 'Card payments failing for 12% of users', customerImpact: true }
3) RAG chain: A rollback takes about four minutes [1].
4) Agent messages:
   human  Our SLO is 99.9% and the error rate is 0.04%. How much error budget is left?
   ai     ...                       (fake model: requests the error_budget tool)
   tool   {"budgetPct":0.1,"remainingPct":0.06,"exhausted":false}
   ai     ...
```

Offline, fake models return scripted text (the fake tool-calling model echoes its input). The *wiring*, tool
execution and parsing are real. With `LLM_PROVIDER=anthropic`, Claude writes the text and decides the tool calls.

## Key design decisions and gotchas (verified)

- **Always set `model` on `ChatAnthropic`**: its built-in default is an older Sonnet.
- **Don't set `temperature`/`topP`/`topK`** for current Claude models: the API rejects them. ChatAnthropic does not
  send its default disabled-thinking value, so Opus 5.5 works with defaults.
- **Portable structured output** (prompt + JSON parser + Zod) works with any model. `model.withStructuredOutput(schema)`
  is more robust with providers that support tool calling.
- **Custom retriever:** subclassing `BaseRetriever` avoids depending on a vector-store package, and any store (project
  07) can sit behind it.
- **Frameworks are optional:** compare this project with project 08's plain-TypeScript RAG (Book 07, "Frameworks vs Plain Code").

## Troubleshooting

| Problem | Fix |
|---|---|
| `400 temperature ... not supported` | Remove sampling params from `ChatAnthropic` |
| `Invalid incident JSON` | The model added prose; JsonOutputParser handles fences, but schema mismatches still fail. Tighten the prompt or use `withStructuredOutput` |
| TS4114 `override` errors | `noImplicitOverride` is on: mark overridden members (`override _getRelevantDocuments`) |
| Agent never calls tools (live) | Improve tool descriptions: say *when* to use them |

## Exercises

1. Replace the JSON parser in `incidentExtractor` with `model.withStructuredOutput(Incident)` in live mode and compare robustness.
2. Add a `RunnableWithFallbacks`: if the primary model errors, fall back to a cheaper model (`claude-haiku-5-5`).
3. Wrap project 07's `HnswIndex` in a `BaseRetriever` and use it in `ragChain`.
4. Add a third tool (`search_runbooks`) backed by `InMemoryRetriever` and test a two-step agent run with `FakeToolCallingModel`.
5. Stream the RAG chain token by token to the console with `.stream()`.
