import { Document } from "@langchain/core/documents";
import { Embeddings } from "@langchain/core/embeddings";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { StringOutputParser } from "@langchain/core/output_parsers";
import { ChatPromptTemplate } from "@langchain/core/prompts";
import { BaseRetriever } from "@langchain/core/retrievers";
import { RunnableLambda, RunnablePassthrough, RunnableSequence } from "@langchain/core/runnables";

/** Offline feature-hashing embeddings (same idea as project 05), wrapped in LangChain's Embeddings interface. */
export class HashingEmbeddings extends Embeddings {
  constructor(private readonly dims = 256) {
    super({});
  }
  private embed(text: string): number[] {
    const v = new Array<number>(this.dims).fill(0);
    for (const w of text.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
      for (const f of [w, ...Array.from({ length: Math.max(0, w.length - 2) }, (_, i) => w.slice(i, i + 3))]) {
        let h = 0x811c9dc5;
        for (let i = 0; i < f.length; i++) h = Math.imul(h ^ f.charCodeAt(i), 0x01000193);
        v[(h >>> 0) % this.dims]! += f === w ? 1 : 0.3;
      }
    }
    const n = Math.hypot(...v) || 1;
    return v.map((x) => x / n);
  }
  async embedDocuments(texts: string[]): Promise<number[][]> {
    return texts.map((t) => this.embed(t));
  }
  async embedQuery(text: string): Promise<number[]> {
    return this.embed(text);
  }
}

/** Minimal custom retriever: subclass BaseRetriever and implement _getRelevantDocuments. */
export class InMemoryRetriever extends BaseRetriever {
  override lc_namespace = ["ai-engineering-mastery", "retrievers"];
  private vectors: number[][] = [];
  constructor(private readonly docs: Document[], private readonly embeddings: Embeddings, private readonly k = 2) {
    super();
  }
  static async fromTexts(texts: { text: string; source: string }[], embeddings: Embeddings, k = 2) {
    const r = new InMemoryRetriever(texts.map((t) => new Document({ pageContent: t.text, metadata: { source: t.source } })), embeddings, k);
    r.vectors = await embeddings.embedDocuments(texts.map((t) => t.text));
    return r;
  }
  override async _getRelevantDocuments(query: string): Promise<Document[]> {
    const q = await this.embeddings.embedQuery(query);
    return this.vectors
      .map((v, i) => ({ i, score: v.reduce((s, x, j) => s + x * q[j]!, 0) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, this.k)
      .map(({ i }) => this.docs[i]!);
  }
}

export const formatDocs = (docs: Document[]) => docs.map((d, i) => `<document index="${i + 1}" source="${d.metadata.source}">${d.pageContent}</document>`).join("\n");

const ragPrompt = ChatPromptTemplate.fromMessages([
  ["system", "Answer only from the documents and cite [n]. If the answer is not there, say you don't know.\n<documents>\n{context}\n</documents>"],
  ["human", "{question}"],
]);

/** The classic LCEL RAG chain: {context: retriever | format, question: passthrough} | prompt | model | parser. */
export function ragChain(retriever: BaseRetriever, model: BaseChatModel) {
  return RunnableSequence.from([
    { context: retriever.pipe(RunnableLambda.from(formatDocs)), question: new RunnablePassthrough() },
    ragPrompt,
    model,
    new StringOutputParser(),
  ]);
}
