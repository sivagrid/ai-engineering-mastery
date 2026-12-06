/** Requires Docker: npm run db:up, then npm run demo:pg */
import pg from "pg";
import { PgVectorStore } from "../stores/pgvector.js";
import { clusteredVectors } from "./data.js";

try { process.loadEnvFile(); } catch { /* defaults */ }
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5433/vectors" });
try {
  const store = new PgVectorStore(pool, 64, "demo_vectors");
  await store.init();
  const vectors = clusteredVectors(2000, 64);
  await store.upsert(vectors.map((v, i) => ({ id: `v${i}`, vector: v, metadata: { tenant: i % 2 ? "acme" : "globex" } })));
  console.log("rows:", await store.count());
  console.log("top-3 (tenant=acme):", await store.query(vectors[1]!, 3, { tenant: "acme" }));
} catch (e) {
  console.error("pgvector demo failed — is the database running? (npm run db:up)\n", (e as Error).message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
