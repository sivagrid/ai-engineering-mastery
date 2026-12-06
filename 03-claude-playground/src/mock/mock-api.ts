/**
 * In-process fake of the Claude Messages API, plugged into the official SDK through its `fetch` option.
 *
 * Why: you can run every example and test offline, and the REAL SDK code path is exercised
 * (request serialisation, SSE stream parsing, typed errors, retries, helpers like toolRunner/parse).
 *
 * The fake mirrors a few real validation rules of current models (verified 2026-12-06):
 *   - max_tokens is required
 *   - temperature / top_p / top_k are rejected
 *   - thinking.budget_tokens is rejected (use adaptive thinking + effort)
 * Its *answers* are canned/heuristic — it is not a language model.
 */

/* eslint-disable @typescript-eslint/no-explicit-any -- the fake deals with raw JSON request bodies */
type Json = any;

export type MockBlock =
  | { type: "text"; text: string; citations?: Json[] }
  | { type: "tool_use"; id: string; name: string; input: Json };

export interface MockReply {
  content: MockBlock[];
  stop_reason?: "end_turn" | "tool_use" | "max_tokens" | "refusal";
}

export interface MockError {
  status: number;
  type: string;
  message: string;
  headers?: Record<string, string>;
}

export type Responder = (body: Json, ctx: { path: string; callIndex: number }) => MockReply | MockError | undefined;

export interface MockApiOptions {
  /** Custom responder; return undefined to fall back to the default behaviour. */
  responder?: Responder;
  /** Artificial delay between streamed chunks (ms). */
  streamDelayMs?: number;
}

export interface MockApi {
  fetch: typeof fetch;
  requests: { path: string; body: Json; headers: Record<string, string> }[];
}

const estimate = (v: unknown) => Math.max(1, Math.ceil(JSON.stringify(v ?? "").length / 4));
let idCounter = 0;
const newId = (prefix: string) => `${prefix}_mock${String(++idCounter).padStart(6, "0")}`;

export function createMockApi(opts: MockApiOptions = {}): MockApi {
  const requests: MockApi["requests"] = [];
  const cacheStore = new Set<string>();
  let callIndex = 0;

  const mockFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    const headers = Object.fromEntries(new Headers(init?.headers).entries());
    requests.push({ path: url.pathname, body, headers });
    const ctx = { path: url.pathname, callIndex: callIndex++ };

    if (url.pathname.endsWith("/v1/messages/count_tokens")) {
      return json(200, { input_tokens: estimate([body.system, body.messages, body.tools]) });
    }
    if (!url.pathname.endsWith("/v1/messages")) return json(404, errorBody("not_found_error", `No mock route for ${url.pathname}`));

    const invalid = validate(body);
    if (invalid) return json(400, errorBody("invalid_request_error", invalid));

    const custom = opts.responder?.(body, ctx);
    if (custom && "status" in custom) return json(custom.status, errorBody(custom.type, custom.message), custom.headers);
    const reply = custom ?? defaultReply(body);
    const message = toMessage(body, reply, cacheStore);
    return body.stream ? sse(message, opts.streamDelayMs ?? 0) : json(200, message);
  }) as typeof fetch;

  return { fetch: mockFetch, requests };
}

function validate(body: Json): string | undefined {
  if (typeof body.max_tokens !== "number") return "max_tokens: Field required";
  for (const p of ["temperature", "top_p", "top_k"]) {
    if (p in body) return `${p}: is not supported for this model. Steer with instructions or output_config.effort.`;
  }
  if (body.thinking?.budget_tokens !== undefined) return "thinking.budget_tokens is not supported for this model. Use thinking: {type: \"adaptive\"} and output_config.effort.";
  if (!Array.isArray(body.messages) || body.messages.length === 0) return "messages: at least one message is required";
  if (body.messages[0].role !== "user") return "messages: first message must use the user role";
  return undefined;
}

function textOf(content: Json): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((b: Json) => (b.type === "text" ? b.text : b.type === "tool_result" ? textOf(b.content) : b.type === "document" ? `[document:${b.title ?? "untitled"}]` : ""))
    .join(" ");
}

/** Default heuristics so every example produces sensible output offline. */
function defaultReply(body: Json): MockReply {
  const last = body.messages.at(-1);
  const lastText = textOf(last?.content);
  const hasToolResults = Array.isArray(last?.content) && last.content.some((b: Json) => b.type === "tool_result");
  const clientTools = (body.tools ?? []).filter((t: Json) => t.input_schema);

  // 1. Structured output requested -> JSON that satisfies the schema
  const schema = body.output_config?.format?.schema;
  if (schema) return { content: [{ type: "text", text: JSON.stringify(sampleFromSchema(schema, lastText)) }] };

  // 2. Tools available and not yet called -> call the first relevant tool
  if (clientTools.length && !hasToolResults) {
    const tool = clientTools.find((t: Json) => lastText.toLowerCase().includes(String(t.name).split("_").pop()!)) ?? clientTools[0];
    return { stop_reason: "tool_use", content: [{ type: "text", text: `I'll use the ${tool.name} tool.` }, { type: "tool_use", id: newId("toolu"), name: tool.name, input: sampleFromSchema(tool.input_schema, lastText) }] };
  }
  // 3. Tool results present -> summarise them
  if (hasToolResults) return { content: [{ type: "text", text: `Based on the tool results: ${lastText.trim()}` }] };

  // 4. Documents with citations enabled -> cite the first sentence of the first document
  const doc = (Array.isArray(last?.content) ? last.content : []).find((b: Json) => b.type === "document" && b.citations?.enabled);
  if (doc) {
    const data: string = doc.source?.data ?? "";
    const sentence = (data.split(/(?<=[.!?])\s/)[0] ?? "").trim();
    return {
      content: [
        { type: "text", text: "According to the document, " },
        { type: "text", text: sentence, citations: [{ type: "char_location", cited_text: sentence, document_index: 0, document_title: doc.title ?? null, start_char_index: 0, end_char_index: sentence.length }] },
      ],
    };
  }
  return { content: [{ type: "text", text: `Mock reply to: "${lastText.slice(0, 80)}"` }] };
}

/** Produce a value that validates against a (simple) JSON Schema, using hints from the prompt. */
export function sampleFromSchema(schema: Json, hint = ""): Json {
  if (!schema || typeof schema !== "object") return null;
  if (schema.enum) return schema.enum[0];
  if (schema.const !== undefined) return schema.const;
  const type = Array.isArray(schema.type) ? schema.type.find((t: string) => t !== "null") : schema.type;
  if (schema.anyOf) return sampleFromSchema(schema.anyOf.find((s: Json) => s.type !== "null") ?? schema.anyOf[0], hint);
  switch (type) {
    case "object": {
      const out: Json = {};
      for (const [k, v] of Object.entries<Json>(schema.properties ?? {})) out[k] = sampleProperty(k, v, hint);
      return out;
    }
    case "array":
      return [sampleFromSchema(schema.items, hint)];
    case "integer":
      return 1;
    case "number":
      return 1.5;
    case "boolean":
      return true;
    case "string":
      return schema.format === "email" ? "user@example.com" : "sample";
    default:
      return null;
  }
}

function sampleProperty(key: string, schema: Json, hint: string): Json {
  const k = key.toLowerCase();
  if (schema.type === "string" || (Array.isArray(schema.type) && schema.type.includes("string"))) {
    if (/location|city/.test(k)) return hint.match(/\b(?:in|for|at)\s+([A-Z][a-zA-Z]+(?:\s[A-Z][a-zA-Z]+)?)/)?.[1] ?? "Paris";
    if (/expression/.test(k)) return hint.match(/[\d(][\d\s+\-*/().]*\d\)?/)?.[0]?.trim() ?? "2 + 2";
    if (/email/.test(k)) return hint.match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0] ?? "user@example.com";
    if (/name/.test(k)) return hint.match(/\b([A-Z][a-z]+ [A-Z][a-z]+)\b/)?.[1] ?? "Jane Doe";
  }
  return sampleFromSchema(schema, hint);
}

function toMessage(body: Json, reply: MockReply, cacheStore: Set<string>): Json {
  const outputTokens = estimate(reply.content);
  const { cacheRead, cacheWrite, uncached } = cacheUsage(body, cacheStore);
  return {
    id: newId("msg"),
    type: "message",
    role: "assistant",
    model: body.model,
    content: reply.content,
    stop_reason: reply.stop_reason ?? (reply.content.some((b) => b.type === "tool_use") ? "tool_use" : "end_turn"),
    stop_sequence: null,
    stop_details: null,
    usage: {
      input_tokens: uncached,
      output_tokens: outputTokens,
      cache_creation_input_tokens: cacheWrite,
      cache_read_input_tokens: cacheRead,
      server_tool_use: null,
      service_tier: "standard",
    },
  };
}

/** Simulates prompt caching: the prefix up to the last cache_control breakpoint is "cached" on first use. */
function cacheUsage(body: Json, store: Set<string>) {
  const parts: Json[] = [body.tools ?? null, body.system ?? null, ...(body.messages ?? [])];
  const serialized = JSON.stringify(parts);
  const total = estimate(parts);
  const marker = serialized.lastIndexOf('"cache_control"');
  const autoCache = body.cache_control !== undefined;
  if (marker < 0 && !autoCache) return { cacheRead: 0, cacheWrite: 0, uncached: total };
  const prefix = autoCache ? serialized : serialized.slice(0, marker);
  const prefixTokens = Math.min(total, estimate(prefix));
  if (store.has(prefix)) return { cacheRead: prefixTokens, cacheWrite: 0, uncached: Math.max(1, total - prefixTokens) };
  store.add(prefix);
  return { cacheRead: 0, cacheWrite: prefixTokens, uncached: Math.max(1, total - prefixTokens) };
}

function json(status: number, payload: Json, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json", "request-id": newId("req"), ...headers } });
}

const errorBody = (type: string, message: string) => ({ type: "error", error: { type, message } });

/** Emit a message as the real SSE event sequence. */
function sse(message: Json, delayMs: number): Response {
  const encoder = new TextEncoder();
  const events: [string, Json][] = [];
  const { content, ...rest } = message;
  events.push(["message_start", { type: "message_start", message: { ...rest, content: [], stop_reason: null, usage: { ...message.usage, output_tokens: 1 } } }]);
  content.forEach((block: MockBlock, index: number) => {
    if (block.type === "text") {
      events.push(["content_block_start", { type: "content_block_start", index, content_block: { type: "text", text: "" } }]);
      for (const chunk of block.text.match(/.{1,12}(\s|$)|.{1,12}/g) ?? []) {
        events.push(["content_block_delta", { type: "content_block_delta", index, delta: { type: "text_delta", text: chunk } }]);
      }
    } else {
      events.push(["content_block_start", { type: "content_block_start", index, content_block: { type: "tool_use", id: block.id, name: block.name, input: {} } }]);
      events.push(["content_block_delta", { type: "content_block_delta", index, delta: { type: "input_json_delta", partial_json: JSON.stringify(block.input) } }]);
    }
    events.push(["content_block_stop", { type: "content_block_stop", index }]);
  });
  events.push(["message_delta", { type: "message_delta", delta: { stop_reason: message.stop_reason, stop_sequence: null }, usage: { output_tokens: message.usage.output_tokens } }]);
  events.push(["message_stop", { type: "message_stop" }]);

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      for (const [event, data] of events) {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
      }
      controller.close();
    },
  });
  return new Response(stream, { status: 200, headers: { "content-type": "text/event-stream", "request-id": newId("req") } });
}
