import pg from "pg";
import { describe, expect, it } from "vitest";
import { clusteredVectors } from "../src/bench/data.js";
import { FlatIndex } from "../src/stores/flat.js";
import { HnswIndex } from "../src/stores/hnsw.js";
import { PgVectorStore } from "../src/stores/pgvector.js";
import type { VectorStore } from "../src/types.js";

const DIMS = 32;
const data = clusteredVectors(1200, DIMS, 12);
const records = data.slice(0, 1000).map((vector, i) => ({ id: `v${i}`, vector, metadata: { tenant: i % 3 === 0 ? "acme" : "other" } }));
const queries = data.slice(1000, 1050);

/** Contract tests every VectorStore must satisfy. */
function contract(name: string, make: () => VectorStore) {
  describe(`${name} contract`, () => {
    it("upserts, counts, queries and returns itself as nearest neighbour", async () => {
      const s = make();
      await s.upsert(records.slice(0, 200));
      expect(await s.count()).toBe(200);
      const [top] = await s.query(records[5]!.vector, 1);
      expect(top!.id).toBe("v5");
      expect(top!.score).toBeCloseTo(1, 4);
    });
    it("applies metadata filters", async () => {
      const s = make();
      await s.upsert(records.slice(0, 300));
      const hits = await s.query(queries[0]!, 10, { tenant: "acme" });
      expect(hits.length).toBe(10);
      expect(hits.every((h) => h.metadata?.tenant === "acme")).toBe(true);
    });
    it("updates on re-upsert and deletes", async () => {
      const s = make();
      await s.upsert(records.slice(0, 50));
      await s.upsert([{ id: "v1", vector: records[40]!.vector }]);
      expect((await s.query(records[40]!.vector, 2)).map((h) => h.id)).toContain("v1");
      await s.delete(["v1"]);
      expect(await s.count()).toBe(49);
      expect((await s.query(records[40]!.vector, 5)).map((h) => h.id)).not.toContain("v1");
    });
    it("rejects wrong dimensions and zero vectors", async () => {
      const s = make();
      await expect(s.upsert([{ id: "x", vector: [1, 2] }])).rejects.toThrow(/dimensions/);
      await expect(s.upsert([{ id: "z", vector: new Array(DIMS).fill(0) }])).rejects.toThrow(/Zero vector/);
    });
  });
}

contract("FlatIndex", () => new FlatIndex(DIMS));
contract("HnswIndex", () => new HnswIndex(DIMS, { M: 8, efConstruction: 64, efSearch: 64 }));

describe("HNSW quality", () => {
  it("reaches high recall@10 vs exact search, and recall grows with efSearch", async () => {
    const flat = new FlatIndex(DIMS);
    const hnsw = new HnswIndex(DIMS, { M: 12, efConstruction: 100 });
    await flat.upsert(records);
    await hnsw.upsert(records);
    const recall = async (ef: number) => {
      hnsw.efSearch = ef;
      let hits = 0;
      for (const q of queries) {
        const truth = new Set((await flat.query(q, 10)).map((r) => r.id));
        for (const r of await hnsw.query(q, 10)) if (truth.has(r.id)) hits++;
      }
      return hits / (queries.length * 10);
    };
    const low = await recall(10);
    const high = await recall(100);
    expect(high).toBeGreaterThanOrEqual(low);
    expect(high).toBeGreaterThan(0.95);
  });
  it("builds a multi-layer graph with fewer nodes on higher layers", async () => {
    const hnsw = new HnswIndex(DIMS, { M: 8 });
    await hnsw.upsert(records);
    const { levels } = hnsw.stats();
    expect(levels[0]!).toBeGreaterThan(levels[1] ?? 0);
  });
});

describe("PgVectorStore", () => {
  it("formats vector literals and rejects unsafe table names", () => {
    expect(PgVectorStore.literal([1, 0.5])).toBe("[1,0.5]");
    expect(() => new PgVectorStore({} as pg.Pool, 3, "x; DROP TABLE users")).toThrow(/Unsafe/);
  });
});

// Integration test against a real Postgres+pgvector — runs only when DATABASE_URL is set (npm run db:up).
describe.skipIf(!process.env.DATABASE_URL)("PgVectorStore integration", () => {
  contract("PgVectorStore", () => {
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
    const store = new PgVectorStore(pool, DIMS, `t_${Math.random().toString(36).slice(2, 8)}`);
    const ready = store.init();
    return new Proxy(store, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? async (...args: unknown[]) => { await ready; return value.apply(target, args); } : value;
      },
    });
  });
});
