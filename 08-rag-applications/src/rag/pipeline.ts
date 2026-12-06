import path from "node:path";
import { createEmbedder, type Embedder } from "../embeddings/embedders.js";
import { checkGrounding, type GroundingReport } from "../generation/grounding.js";
import { createExtractiveRagMock } from "../generation/mock-rag.js";
import { buildRagRequest } from "../generation/prompt.js";
import { chunkDocument, type Chunk, type SourceDocument } from "../ingestion/chunking.js";
import { loadDirectory } from "../ingestion/loader.js";
import { AnthropicProvider } from "../llm/anthropic-provider.js";
import type { LlmProvider, Usage } from "../llm/types.js";
import { HybridRetriever, type RetrievedChunk } from "../retrieval/retriever.js";
import type { RagConfig } from "./config.js";

export interface Citation {
  index: number;
  chunkId: string;
  docId: string;
  title: string;
  section: string;
  snippet: string;
}

export interface RagAnswer {
  question: string;
  answer: string;
  citations: Citation[];
  grounding: GroundingReport;
  retrieved: { chunkId: string; score: number; bm25Rank?: number; vectorRank?: number }[];
  usage: Usage;
  latencyMs: { retrieval: number; generation: number };
}

/**
 * Framework-agnostic RAG pipeline (clean architecture: NestJS is only the delivery layer).
 * ingest -> chunk -> index -> retrieve -> build prompt -> generate -> verify grounding -> cite
 */
export class RagPipeline {
  private documents: SourceDocument[] = [];
  private chunks: Chunk[] = [];

  constructor(
    private readonly config: RagConfig,
    private readonly llm: LlmProvider,
    private readonly embedder: Embedder,
    private readonly retriever = new HybridRetriever(embedder),
  ) {}

  static fromConfig(config: RagConfig, llm?: LlmProvider): RagPipeline {
    const provider =
      llm ??
      (config.LLM_PROVIDER === "anthropic"
        ? new AnthropicProvider({ apiKey: config.ANTHROPIC_API_KEY!, model: config.ANTHROPIC_MODEL, effort: config.ANTHROPIC_EFFORT })
        : createExtractiveRagMock());
    return new RagPipeline(config, provider, createEmbedder({ EMBEDDER: config.EMBEDDER }));
  }

  async ingestDirectory(dir = this.config.DOCS_DIR): Promise<{ documents: number; chunks: number }> {
    return this.ingest(loadDirectory(path.resolve(dir)));
  }

  async ingest(docs: SourceDocument[]): Promise<{ documents: number; chunks: number }> {
    const opts = { size: this.config.CHUNK_SIZE, overlap: this.config.CHUNK_OVERLAP };
    this.documents = docs;
    this.chunks = docs.flatMap((d) => chunkDocument(d, this.config.CHUNK_STRATEGY, opts));
    await this.retriever.index(this.chunks);
    return { documents: docs.length, chunks: this.chunks.length };
  }

  listChunks(docId?: string): Chunk[] {
    return docId ? this.chunks.filter((c) => c.docId === docId) : this.chunks;
  }

  async retrieve(question: string, k = this.config.TOP_K): Promise<RetrievedChunk[]> {
    return this.retriever.retrieve(question, { k });
  }

  async ask(question: string, k = this.config.TOP_K): Promise<RagAnswer> {
    if (!this.chunks.length) throw new Error("No documents indexed. Call ingest first.");
    const t0 = performance.now();
    const retrieved = await this.retrieve(question, k);
    const t1 = performance.now();
    const response = await this.llm.complete(buildRagRequest(question, retrieved));
    const t2 = performance.now();
    const answer = response.text.trim();
    const grounding = checkGrounding(answer, retrieved);
    const citations = grounding.citedIndexes
      .filter((n) => n >= 1 && n <= retrieved.length)
      .map((n) => {
        const c = retrieved[n - 1]!.chunk;
        return { index: n, chunkId: c.id, docId: c.docId, title: c.title, section: c.section, snippet: c.text.slice(0, 200) };
      });
    return {
      question,
      answer,
      citations,
      grounding,
      retrieved: retrieved.map((r) => ({ chunkId: r.chunk.id, score: Number(r.score.toFixed(4)), ...(r.bm25Rank ? { bm25Rank: r.bm25Rank } : {}), ...(r.vectorRank ? { vectorRank: r.vectorRank } : {}) })),
      usage: response.usage,
      latencyMs: { retrieval: Math.round(t1 - t0), generation: Math.round(t2 - t1) },
    };
  }

  get stats() {
    return { documents: this.documents.length, chunks: this.chunks.length, strategy: this.config.CHUNK_STRATEGY, llm: this.llm.name, embedder: this.embedder.name };
  }
}
