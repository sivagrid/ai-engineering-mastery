import { dot, matches, toUnit, type Filter, type Metadata, type QueryResult, type VectorRecord, type VectorStore } from "../types.js";

/**
 * Hierarchical Navigable Small World (HNSW) index — Malkov & Yashunin, 2016 (arXiv:1603.09320).
 *
 * Idea: a multi-layer proximity graph. Upper layers are sparse "express lanes"; layer 0 contains every node.
 * Search descends greedily from the top layer, then does a best-first beam search (width efSearch) on layer 0.
 *
 * Parameters:
 *   M               max neighbours per node per layer (layer 0 allows 2·M). Higher -> better recall, more memory.
 *   efConstruction  beam width while inserting. Higher -> better graph quality, slower builds.
 *   efSearch        beam width while querying. Higher -> better recall, slower queries. Tunable at query time.
 *
 * Simplifications vs production libraries (hnswlib, pgvector, Qdrant): no neighbour-selection heuristic
 * (we keep the M closest), deletes are soft (tombstones), single-threaded, in-memory.
 */
export interface HnswOptions {
  M?: number;
  efConstruction?: number;
  efSearch?: number;
  seed?: number;
}

interface Node {
  id: string;
  vector: Float32Array;
  metadata?: Metadata;
  level: number;
  neighbours: number[][]; // neighbours[layer] = node indexes
  deleted: boolean;
}

/** Binary heap keyed by distance; `max` flips ordering. */
class Heap {
  private readonly items: { d: number; n: number }[] = [];
  constructor(private readonly max: boolean) {}
  get size() {
    return this.items.length;
  }
  peek() {
    return this.items[0];
  }
  private before(a: { d: number }, b: { d: number }) {
    return this.max ? a.d > b.d : a.d < b.d;
  }
  push(d: number, n: number) {
    const a = this.items;
    a.push({ d, n });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.before(a[i]!, a[p]!)) break;
      [a[i], a[p]] = [a[p]!, a[i]!];
      i = p;
    }
  }
  pop() {
    const a = this.items;
    const top = a[0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && this.before(a[l]!, a[m]!)) m = l;
        if (r < a.length && this.before(a[r]!, a[m]!)) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m]!, a[i]!];
        i = m;
      }
    }
    return top;
  }
  toSortedArray() {
    return [...this.items].sort((x, y) => x.d - y.d);
  }
}

export class HnswIndex implements VectorStore {
  readonly name = "hnsw";
  private readonly nodes: Node[] = [];
  private readonly idToIndex = new Map<string, number>();
  private entryPoint = -1;
  private maxLevel = -1;
  private readonly M: number;
  private readonly efConstruction: number;
  efSearch: number;
  private readonly mL: number;
  private rngState: number;

  constructor(readonly dimensions: number, opts: HnswOptions = {}) {
    this.M = opts.M ?? 16;
    this.efConstruction = opts.efConstruction ?? 100;
    this.efSearch = opts.efSearch ?? 50;
    this.mL = 1 / Math.log(this.M);
    this.rngState = (opts.seed ?? 42) >>> 0;
    if (this.M < 2) throw new Error("M must be >= 2");
  }

  /** Distance = 1 − cosine for unit vectors (smaller is closer). */
  private distance(a: Float32Array, b: Float32Array) {
    return 1 - dot(a, b);
  }

  private random() {
    this.rngState = (this.rngState + 0x6d2b79f5) >>> 0;
    let t = this.rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Level distribution: P(level >= l) = exp(−l / mL) — exponentially fewer nodes on higher layers. */
  private randomLevel() {
    return Math.floor(-Math.log(Math.max(this.random(), 1e-12)) * this.mL);
  }

  /** Best-first beam search on one layer; returns up to `ef` closest nodes (ascending distance). */
  private searchLayer(q: Float32Array, entries: number[], ef: number, layer: number) {
    const visited = new Set<number>(entries);
    const candidates = new Heap(false); // closest first
    const results = new Heap(true); // furthest first (so we can evict)
    for (const e of entries) {
      const d = this.distance(q, this.nodes[e]!.vector);
      candidates.push(d, e);
      results.push(d, e);
    }
    while (candidates.size) {
      const c = candidates.pop()!;
      if (results.size >= ef && c.d > results.peek()!.d) break;
      for (const nb of this.nodes[c.n]!.neighbours[layer] ?? []) {
        if (visited.has(nb)) continue;
        visited.add(nb);
        const d = this.distance(q, this.nodes[nb]!.vector);
        if (results.size < ef || d < results.peek()!.d) {
          candidates.push(d, nb);
          results.push(d, nb);
          if (results.size > ef) results.pop();
        }
      }
    }
    return results.toSortedArray();
  }

  private insert(id: string, vector: Float32Array, metadata?: Metadata) {
    const level = this.randomLevel();
    const index = this.nodes.length;
    const node: Node = { id, vector, level, neighbours: Array.from({ length: level + 1 }, () => []), deleted: false, ...(metadata ? { metadata } : {}) };
    this.nodes.push(node);
    this.idToIndex.set(id, index);
    if (this.entryPoint < 0) {
      this.entryPoint = index;
      this.maxLevel = level;
      return;
    }
    let ep = [this.entryPoint];
    // 1) greedy descent through layers above the new node's level
    for (let l = this.maxLevel; l > level; l--) ep = [this.searchLayer(vector, ep, 1, l)[0]!.n];
    // 2) connect on each layer from min(level, maxLevel) down to 0
    for (let l = Math.min(level, this.maxLevel); l >= 0; l--) {
      const found = this.searchLayer(vector, ep, this.efConstruction, l);
      const maxConn = l === 0 ? 2 * this.M : this.M;
      const selected = found.slice(0, this.M).map((f) => f.n);
      node.neighbours[l] = selected;
      for (const nb of selected) {
        const list = this.nodes[nb]!.neighbours[l]!;
        list.push(index);
        if (list.length > maxConn) {
          // prune: keep the closest maxConn neighbours of nb
          const base = this.nodes[nb]!.vector;
          list.sort((a, b) => this.distance(base, this.nodes[a]!.vector) - this.distance(base, this.nodes[b]!.vector));
          list.length = maxConn;
        }
      }
      ep = found.map((f) => f.n);
    }
    if (level > this.maxLevel) {
      this.maxLevel = level;
      this.entryPoint = index;
    }
  }

  async upsert(records: VectorRecord[]): Promise<void> {
    for (const r of records) {
      const v = toUnit(r.vector, this.dimensions);
      const existing = this.idToIndex.get(r.id);
      if (existing !== undefined) this.nodes[existing]!.deleted = true; // re-insert updated vector
      this.insert(r.id, v, r.metadata);
    }
  }

  async query(vector: Float32Array | number[], k: number, filter?: Filter): Promise<QueryResult[]> {
    if (this.entryPoint < 0) return [];
    const q = toUnit(vector, this.dimensions);
    let ep = [this.entryPoint];
    for (let l = this.maxLevel; l > 0; l--) ep = [this.searchLayer(q, ep, 1, l)[0]!.n];
    // Filtering after search can starve results; widen the beam when a filter is present.
    const ef = Math.max(this.efSearch, k) * (filter ? 4 : 1);
    const found = this.searchLayer(q, ep, ef, 0);
    const out: QueryResult[] = [];
    for (const f of found) {
      const n = this.nodes[f.n]!;
      if (n.deleted || this.idToIndex.get(n.id) !== f.n || !matches(n.metadata, filter)) continue;
      out.push({ id: n.id, score: 1 - f.d, ...(n.metadata ? { metadata: n.metadata } : {}) });
      if (out.length === k) break;
    }
    return out;
  }

  async delete(ids: string[]): Promise<void> {
    for (const id of ids) {
      const i = this.idToIndex.get(id);
      if (i !== undefined) {
        this.nodes[i]!.deleted = true; // tombstone: node still routes searches
        this.idToIndex.delete(id);
      }
    }
  }

  async count(): Promise<number> {
    return this.idToIndex.size;
  }

  stats() {
    const levels = new Map<number, number>();
    for (const n of this.nodes) levels.set(n.level, (levels.get(n.level) ?? 0) + 1);
    return { nodes: this.nodes.length, maxLevel: this.maxLevel, levels: Object.fromEntries([...levels].sort((a, b) => a[0] - b[0])) };
  }
}
