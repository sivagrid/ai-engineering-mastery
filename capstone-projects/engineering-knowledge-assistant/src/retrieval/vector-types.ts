export type Metadata = Record<string, string | number | boolean>;

export interface VectorRecord {
  id: string;
  vector: Float32Array | number[];
  metadata?: Metadata;
}

export interface QueryResult {
  id: string;
  /** Cosine similarity (higher is more similar). */
  score: number;
  metadata?: Metadata;
}

/** Equality filter on metadata fields, e.g. { tenant: "acme", lang: "en" }. */
export type Filter = Partial<Metadata>;

/**
 * The abstraction every store implements (Dependency Inversion: RAG code depends on this, not on a vendor).
 * Vectors are expected to be L2-normalised; implementations normalise defensively.
 */
export interface VectorStore {
  readonly name: string;
  readonly dimensions: number;
  upsert(records: VectorRecord[]): Promise<void>;
  query(vector: Float32Array | number[], k: number, filter?: Filter): Promise<QueryResult[]>;
  delete(ids: string[]): Promise<void>;
  count(): Promise<number>;
}

export function toUnit(v: Float32Array | number[], dims: number): Float32Array {
  if (v.length !== dims) throw new Error(`Expected ${dims} dimensions, got ${v.length}`);
  let n = 0;
  for (let i = 0; i < v.length; i++) n += v[i]! * v[i]!;
  n = Math.sqrt(n);
  if (n === 0) throw new Error("Zero vector cannot be indexed (cosine undefined)");
  const out = new Float32Array(dims);
  for (let i = 0; i < dims; i++) out[i] = v[i]! / n;
  return out;
}

export function dot(a: Float32Array, b: Float32Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!;
  return s;
}

export function matches(metadata: Metadata | undefined, filter?: Filter): boolean {
  if (!filter) return true;
  return Object.entries(filter).every(([k, v]) => metadata?.[k] === v);
}
