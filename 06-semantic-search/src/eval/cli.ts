/** Compare BM25, vector and hybrid search on data/queries.json. Run: npm run eval */
import "reflect-metadata";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../app.module.js";
import { SearchService, type SearchMode } from "../search/search.service.js";
import { evaluate, type Qrel } from "./metrics.js";

try { process.loadEnvFile(); } catch { /* defaults */ }
const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
const service = app.get(SearchService);
const qrels: Qrel[] = JSON.parse(fs.readFileSync(fileURLToPath(new URL("../../data/queries.json", import.meta.url)), "utf8"));
const rows = [];
for (const mode of ["bm25", "vector", "hybrid"] as SearchMode[]) {
  const m = await evaluate(qrels, async (q) => (await service.rank(q, mode, 10)).map((r) => r.id));
  rows.push({ mode, "recall@5": m.recallAt5.toFixed(3), MRR: m.mrr.toFixed(3), "nDCG@5": m.ndcgAt5.toFixed(3) });
}
console.log(`Embedder: ${process.env.EMBEDDER ?? "hashing"} | ${qrels.length} labelled queries`);
console.table(rows);
await app.close();
