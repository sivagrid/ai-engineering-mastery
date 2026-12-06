import { Inject, Injectable, NotFoundException, type OnModuleInit } from "@nestjs/common";
import { CORPUS, type SearchDocument } from "../corpus/corpus.js";
import type { Embedder } from "../embeddings/embedders.js";
import { Bm25Index, type ScoredDoc } from "./bm25.js";
import { reciprocalRankFusion } from "./hybrid.js";
import { VectorIndex } from "./vector-index.js";

export const EMBEDDER = Symbol("EMBEDDER");
export type SearchMode = "bm25" | "vector" | "hybrid";

export interface SearchHit {
  id: string;
  title: string;
  snippet: string;
  score: number;
  tags: string[];
}

@Injectable()
export class SearchService implements OnModuleInit {
  private readonly bm25 = new Bm25Index();
  private readonly vectors: VectorIndex;
  private readonly byId = new Map<string, SearchDocument>();

  constructor(
    @Inject(CORPUS) private readonly corpus: SearchDocument[],
    @Inject(EMBEDDER) embedder: Embedder,
  ) {
    this.vectors = new VectorIndex(embedder);
  }

  async onModuleInit(): Promise<void> {
    const items = this.corpus.map((d) => ({ id: d.id, text: `${d.title}. ${d.body}` }));
    for (const d of this.corpus) this.byId.set(d.id, d);
    items.forEach((i) => this.bm25.add(i.id, i.text));
    await this.vectors.addAll(items);
  }

  async rank(query: string, mode: SearchMode, k: number, tag?: string): Promise<ScoredDoc[]> {
    const candidates = Math.max(k * 4, 20); // over-fetch, then filter/fuse
    let ranked: ScoredDoc[];
    if (mode === "bm25") ranked = this.bm25.search(query, candidates);
    else if (mode === "vector") ranked = await this.vectors.search(query, candidates);
    else ranked = reciprocalRankFusion([this.bm25.search(query, candidates), await this.vectors.search(query, candidates)]);
    if (tag) ranked = ranked.filter((r) => this.byId.get(r.id)?.tags.includes(tag));
    return ranked.slice(0, k);
  }

  async search(query: string, mode: SearchMode = "hybrid", k = 5, tag?: string): Promise<SearchHit[]> {
    return (await this.rank(query, mode, k, tag)).map(({ id, score }) => {
      const d = this.byId.get(id)!;
      return { id, title: d.title, snippet: d.body.slice(0, 160), score: Number(score.toFixed(4)), tags: d.tags };
    });
  }

  get(id: string): SearchDocument {
    const doc = this.byId.get(id);
    if (!doc) throw new NotFoundException(`Document ${id} not found`);
    return doc;
  }

  get size(): number {
    return this.byId.size;
  }
}
