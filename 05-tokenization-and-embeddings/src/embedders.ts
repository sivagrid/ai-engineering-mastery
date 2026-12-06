import { terms } from "./tfidf.js";
import { normalize } from "./similarity.js";

/** Common interface for all embedders, so search/RAG code doesn't care which one is used. */
export interface Embedder {
  readonly name: string;
  readonly dimensions: number;
  embed(texts: string[]): Promise<Float32Array[]>;
}

/** FNV-1a 32-bit hash — fast, deterministic, good enough for feature hashing. */
export function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Feature-hashing embedder ("the hashing trick"): words, word bigrams and character trigrams are hashed into a
 * fixed number of buckets with a sign hash to reduce collision bias, then L2-normalised.
 * - deterministic, offline, zero dependencies, no training
 * - captures lexical + some sub-word similarity ("deploy"/"deployment" share trigrams)
 * - does NOT understand synonyms the way a trained model does — use it for tests and offline demos.
 */
export class HashingEmbedder implements Embedder {
  readonly name = "hashing";
  constructor(readonly dimensions = 512) {
    if (!Number.isInteger(dimensions) || dimensions < 8) throw new Error("dimensions must be an integer >= 8");
  }

  embedOne(text: string): Float32Array {
    const v = new Float32Array(this.dimensions);
    const words = terms(text);
    const features: [string, number][] = [];
    words.forEach((w, i) => {
      features.push([`w:${w}`, 1.0]);
      if (i > 0) features.push([`b:${words[i - 1]} ${w}`, 0.5]);
      const padded = `^${w}$`;
      for (let j = 0; j + 3 <= padded.length; j++) features.push([`c:${padded.slice(j, j + 3)}`, 0.3]);
    });
    for (const [f, weight] of features) {
      const h = fnv1a(f);
      const sign = (h & 0x80000000) === 0 ? 1 : -1;
      v[h % this.dimensions]! += sign * weight;
    }
    return normalize(v);
  }

  async embed(texts: string[]): Promise<Float32Array[]> {
    return texts.map((t) => this.embedOne(t));
  }
}

/**
 * Local transformer embeddings via @huggingface/transformers (ONNX runtime, runs on CPU in Node).
 * Optional: install with `npm i @huggingface/transformers`. The model (~25 MB) downloads on first use.
 * all-MiniLM-L6-v2 -> 384 dimensions, trained for semantic similarity.
 */
export class TransformersEmbedder implements Embedder {
  readonly name = "transformers";
  readonly dimensions = 384;
  private extractor?: (texts: string[], opts: { pooling: string; normalize: boolean }) => Promise<{ tolist(): number[][] }>;

  constructor(private readonly model = "Xenova/all-MiniLM-L6-v2") {}

  private async load() {
    if (this.extractor) return this.extractor;
    const pkg = "@huggingface/transformers"; // variable so TypeScript doesn't require the optional package
    let mod: { pipeline: (task: string, model: string) => Promise<unknown> };
    try {
      mod = (await import(pkg)) as typeof mod;
    } catch {
      throw new Error("TransformersEmbedder needs the optional package: npm i @huggingface/transformers");
    }
    this.extractor = (await mod.pipeline("feature-extraction", this.model)) as NonNullable<typeof this.extractor>;
    return this.extractor;
  }

  async embed(texts: string[]): Promise<Float32Array[]> {
    const extractor = await this.load();
    const output = await extractor(texts, { pooling: "mean", normalize: true });
    return output.tolist().map((row) => Float32Array.from(row));
  }
}

export function createEmbedder(env: NodeJS.ProcessEnv = process.env): Embedder {
  const kind = env.EMBEDDER ?? "hashing";
  if (kind === "hashing") return new HashingEmbedder(Number(env.EMBEDDING_DIMENSIONS ?? 512));
  if (kind === "transformers") return new TransformersEmbedder(env.TRANSFORMERS_MODEL);
  throw new Error(`Unknown EMBEDDER "${kind}" (use hashing | transformers)`);
}
