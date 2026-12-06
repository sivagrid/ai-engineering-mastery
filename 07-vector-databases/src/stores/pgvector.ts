import pg from "pg";
import { toUnit, type Filter, type QueryResult, type VectorRecord, type VectorStore } from "../types.js";

/**
 * PostgreSQL + pgvector adapter (https://github.com/pgvector/pgvector).
 *   <=> cosine distance, <-> L2 distance, <#> negative inner product.
 * Uses an HNSW index with vector_cosine_ops. Metadata is JSONB and filtered with the containment operator @>.
 */
export class PgVectorStore implements VectorStore {
  readonly name = "pgvector";
  private readonly table: string;

  constructor(private readonly pool: pg.Pool, readonly dimensions: number, table = "embeddings") {
    if (!/^[a-z_][a-z0-9_]{0,62}$/.test(table)) throw new Error(`Unsafe table name "${table}"`); // identifiers can't be parameterised
    this.table = table;
  }

  static literal(v: Float32Array | number[]): string {
    return `[${Array.from(v).join(",")}]`;
  }

  async init(opts: { m?: number; efConstruction?: number } = {}): Promise<void> {
    const { m = 16, efConstruction = 64 } = opts;
    await this.pool.query("CREATE EXTENSION IF NOT EXISTS vector");
    await this.pool.query(`CREATE TABLE IF NOT EXISTS ${this.table} (id TEXT PRIMARY KEY, embedding vector(${this.dimensions}) NOT NULL, metadata JSONB NOT NULL DEFAULT '{}'::jsonb)`);
    await this.pool.query(`CREATE INDEX IF NOT EXISTS ${this.table}_hnsw ON ${this.table} USING hnsw (embedding vector_cosine_ops) WITH (m = ${Number(m)}, ef_construction = ${Number(efConstruction)})`);
    await this.pool.query(`CREATE INDEX IF NOT EXISTS ${this.table}_meta ON ${this.table} USING gin (metadata)`);
  }

  async upsert(records: VectorRecord[]): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      for (const r of records) {
        await client.query(
          `INSERT INTO ${this.table} (id, embedding, metadata) VALUES ($1, $2::vector, $3::jsonb)
           ON CONFLICT (id) DO UPDATE SET embedding = EXCLUDED.embedding, metadata = EXCLUDED.metadata`,
          [r.id, PgVectorStore.literal(toUnit(r.vector, this.dimensions)), JSON.stringify(r.metadata ?? {})],
        );
      }
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  }

  async query(vector: Float32Array | number[], k: number, filter?: Filter, efSearch = 40): Promise<QueryResult[]> {
    const client = await this.pool.connect();
    try {
      await client.query(`SET hnsw.ef_search = ${Math.max(1, Math.floor(efSearch))}`);
      const { rows } = await client.query<{ id: string; score: number; metadata: Record<string, string | number | boolean> }>(
        `SELECT id, 1 - (embedding <=> $1::vector) AS score, metadata FROM ${this.table}
         WHERE metadata @> $2::jsonb ORDER BY embedding <=> $1::vector LIMIT $3`,
        [PgVectorStore.literal(toUnit(vector, this.dimensions)), JSON.stringify(filter ?? {}), k],
      );
      return rows.map((r) => ({ id: r.id, score: Number(r.score), metadata: r.metadata }));
    } finally {
      client.release();
    }
  }

  async delete(ids: string[]): Promise<void> {
    await this.pool.query(`DELETE FROM ${this.table} WHERE id = ANY($1)`, [ids]);
  }

  async count(): Promise<number> {
    const { rows } = await this.pool.query<{ n: string }>(`SELECT count(*) AS n FROM ${this.table}`);
    return Number(rows[0]!.n);
  }
}
