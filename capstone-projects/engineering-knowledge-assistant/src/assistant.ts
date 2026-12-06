import Anthropic from "@anthropic-ai/sdk";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { createEmbedder, type Embedder } from "./embeddings/embedders.js";
import { checkGrounding, type GroundingReport } from "./generation/grounding.js";
import { createExtractiveRagMock } from "./generation/mock-rag.js";
import { buildRagRequest } from "./generation/prompt.js";
import type { Chunk } from "./ingestion/chunking.js";
import { chunkDirectory, chunkFile } from "./ingestion/loaders.js";
import type { CompletionRequest } from "./llm/types.js";
import { HybridRetriever, type RetrievedChunk } from "./retrieval/retriever.js";

// ---------------------------------------------------------------- configuration
const ConfigSchema = z.object({
  LLM_PROVIDER: z.enum(["mock", "anthropic"]).default("mock"),
  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL: z.string().default("claude-opus-5-5"),
  ANTHROPIC_FAST_MODEL: z.string().default("claude-haiku-5-5"),
  EMBEDDER: z.enum(["hashing", "transformers"]).default("hashing"),
  DOCS_DIR: z.string().default("./data/docs"),
  INDEX_FILE: z.string().default("./data/runtime/index.json"),
  CHUNK_SIZE: z.coerce.number().int().min(30).max(2000).default(120),
  TOP_K: z.coerce.number().int().min(1).max(20).default(4),
});
export type AssistantConfig = z.infer<typeof ConfigSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AssistantConfig {
  const c = ConfigSchema.parse(env);
  if (c.LLM_PROVIDER === "anthropic" && !c.ANTHROPIC_API_KEY) throw new Error("LLM_PROVIDER=anthropic requires ANTHROPIC_API_KEY");
  return c;
}

// ---------------------------------------------------------------- answer models
/** The generator: completes (non-streaming) or streams text for a RAG request. */
export interface AnswerModel {
  readonly name: string;
  complete(req: CompletionRequest): Promise<string>;
  stream(req: CompletionRequest): AsyncIterable<string>;
  /** Rewrite a follow-up question into a standalone query using recent turns. */
  condense(question: string, history: Turn[]): Promise<string>;
}

const FOLLOW_UP = /^(and|what about|how about|also|then|why|is it|does it|what if)\b|\b(it|that|this|they|those|there)\b/i;

/** Offline: extractive answers (project 08) + heuristic condensing (prepend the previous question's subject). */
export class MockAnswerModel implements AnswerModel {
  readonly name = "mock-extractive";
  private readonly inner = createExtractiveRagMock();
  async complete(req: CompletionRequest): Promise<string> {
    return (await this.inner.complete(req)).text;
  }
  async *stream(req: CompletionRequest): AsyncIterable<string> {
    for (const word of (await this.complete(req)).split(/(?<=\s)/)) yield word;
  }
  async condense(question: string, history: Turn[]): Promise<string> {
    const prev = [...history].reverse().find((t) => t.role === "user");
    if (!prev || !FOLLOW_UP.test(question) || question.split(/\s+/).length > 12) return question;
    return `${prev.content} — follow-up: ${question}`;
  }
}

/** Live: Claude answers (streaming) and a fast model condenses follow-ups. */
export class ClaudeAnswerModel implements AnswerModel {
  readonly name: string;
  constructor(private readonly client: Anthropic, private readonly model: string, private readonly fastModel: string) {
    this.name = `claude:${model}`;
  }
  async complete(req: CompletionRequest): Promise<string> {
    let out = "";
    for await (const t of this.stream(req)) out += t;
    return out;
  }
  async *stream(req: CompletionRequest): AsyncIterable<string> {
    const stream = this.client.messages.stream({
      model: this.model,
      max_tokens: req.maxTokens ?? 2048,
      output_config: { effort: "low" },
      ...(req.system ? { system: [{ type: "text" as const, text: req.system, cache_control: { type: "ephemeral" as const } }] } : {}),
      messages: req.messages,
    });
    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") yield event.delta.text;
    }
    const final = await stream.finalMessage();
    if (final.stop_reason === "refusal") yield "\n\n(The model declined to answer this request.)";
  }
  async condense(question: string, history: Turn[]): Promise<string> {
    if (!history.length) return question;
    const res = await this.client.messages.create({
      model: this.fastModel,
      max_tokens: 200,
      output_config: { effort: "low" },
      system: "Rewrite the user's latest question as a standalone search query using the conversation for missing context. Output only the query.",
      messages: [{ role: "user", content: `<conversation>\n${history.slice(-6).map((t) => `${t.role}: ${t.content}`).join("\n")}\n</conversation>\n<question>${question}</question>` }],
    });
    return res.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("").trim() || question;
  }
}

// ---------------------------------------------------------------- assistant
export interface Turn {
  role: "user" | "assistant";
  content: string;
}

export interface Citation {
  index: number;
  docId: string;
  title: string;
  section: string;
  source?: string;
  page?: number;
  snippet: string;
}

export type ChatEvent =
  | { type: "query"; standalone: string }
  | { type: "sources"; sources: Citation[] }
  | { type: "token"; text: string }
  | { type: "done"; answer: string; citations: Citation[]; grounding: GroundingReport };

export interface AnswerResult {
  answer: string;
  standaloneQuestion: string;
  citations: Citation[];
  grounding: GroundingReport;
  sources: Citation[];
}

const toCitation = (r: RetrievedChunk, index: number): Citation => ({
  index,
  docId: r.chunk.docId,
  title: r.chunk.title,
  section: r.chunk.section,
  ...(r.chunk.source ? { source: r.chunk.source } : {}),
  ...(r.chunk.page ? { page: r.chunk.page } : {}),
  snippet: r.chunk.text.slice(0, 220),
});

export class KnowledgeAssistant {
  private chunksByDoc = new Map<string, Chunk[]>();
  private retriever: HybridRetriever;

  constructor(readonly config: AssistantConfig, readonly model: AnswerModel, private readonly embedder: Embedder) {
    this.retriever = new HybridRetriever(embedder);
  }

  static create(config = loadConfig()): KnowledgeAssistant {
    const model =
      config.LLM_PROVIDER === "anthropic"
        ? new ClaudeAnswerModel(new Anthropic({ apiKey: config.ANTHROPIC_API_KEY }), config.ANTHROPIC_MODEL, config.ANTHROPIC_FAST_MODEL)
        : new MockAnswerModel();
    return new KnowledgeAssistant(config, model, createEmbedder({ EMBEDDER: config.EMBEDDER }));
  }

  private get opts() {
    return { size: this.config.CHUNK_SIZE, overlap: Math.floor(this.config.CHUNK_SIZE / 6) };
  }

  /** Replace all chunks of the affected documents (idempotent re-ingestion), then rebuild the index. */
  private async upsertChunks(chunks: Chunk[]): Promise<void> {
    const byDoc = new Map<string, Chunk[]>();
    for (const c of chunks) byDoc.set(c.docId, [...(byDoc.get(c.docId) ?? []), c]);
    for (const [docId, list] of byDoc) this.chunksByDoc.set(docId, list);
    await this.retriever.index([...this.chunksByDoc.values()].flat());
  }

  async ingestDirectory(dir = this.config.DOCS_DIR): Promise<{ documents: number; chunks: number }> {
    await this.upsertChunks(await chunkDirectory(path.resolve(dir), this.opts));
    return this.stats();
  }

  async ingestFile(filename: string, content: Uint8Array): Promise<{ docId: string; chunks: number }> {
    const chunks = await chunkFile(filename, content, this.opts);
    await this.upsertChunks(chunks);
    return { docId: chunks[0]!.docId, chunks: chunks.length };
  }

  async removeDocument(docId: string): Promise<boolean> {
    const existed = this.chunksByDoc.delete(docId);
    if (existed) await this.retriever.index([...this.chunksByDoc.values()].flat());
    return existed;
  }

  listDocuments() {
    return [...this.chunksByDoc.entries()].map(([docId, chunks]) => ({
      docId,
      title: chunks[0]?.title ?? docId,
      source: chunks[0]?.source,
      chunks: chunks.length,
      pages: Math.max(0, ...chunks.map((c) => c.page ?? 0)) || undefined,
    }));
  }

  stats() {
    return { documents: this.chunksByDoc.size, chunks: [...this.chunksByDoc.values()].reduce((s, l) => s + l.length, 0) };
  }

  /** Persist parsed chunks (vectors are cheap to recompute with the hashing embedder; use pgvector for large corpora). */
  save(file = this.config.INDEX_FILE): void {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ version: 1, embedder: this.embedder.name, chunks: [...this.chunksByDoc.values()].flat() }));
  }

  async load(file = this.config.INDEX_FILE): Promise<boolean> {
    if (!fs.existsSync(file)) return false;
    const data = JSON.parse(fs.readFileSync(file, "utf8")) as { chunks: Chunk[] };
    this.chunksByDoc.clear();
    await this.upsertChunks(data.chunks);
    return true;
  }

  async *chat(question: string, history: Turn[] = []): AsyncGenerator<ChatEvent> {
    if (!this.chunksByDoc.size) throw new Error("No documents indexed yet");
    const standalone = await this.model.condense(question, history);
    yield { type: "query", standalone };
    const retrieved = await this.retriever.retrieve(standalone, { k: this.config.TOP_K });
    const sources = retrieved.map((r, i) => toCitation(r, i + 1));
    yield { type: "sources", sources };
    const req = buildRagRequest(question === standalone ? question : `${standalone}\n(Original wording: ${question})`, retrieved);
    let answer = "";
    for await (const text of this.model.stream(req)) {
      answer += text;
      yield { type: "token", text };
    }
    answer = answer.trim();
    const grounding = checkGrounding(answer, retrieved);
    const citations = grounding.citedIndexes.filter((n) => n >= 1 && n <= sources.length).map((n) => sources[n - 1]!);
    yield { type: "done", answer, citations, grounding };
  }

  async ask(question: string, history: Turn[] = []): Promise<AnswerResult> {
    let result: AnswerResult = { answer: "", standaloneQuestion: question, citations: [], sources: [], grounding: { grounded: false, abstained: false, citedIndexes: [], invalidCitations: [], unsupportedSentences: [] } };
    for await (const e of this.chat(question, history)) {
      if (e.type === "query") result.standaloneQuestion = e.standalone;
      if (e.type === "sources") result.sources = e.sources;
      if (e.type === "done") result = { ...result, answer: e.answer, citations: e.citations, grounding: e.grounding };
    }
    return result;
  }
}
