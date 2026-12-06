/** Recall vs latency: HNSW at several efSearch values against exact flat search. Run: npm run bench [-- 20000] */
import { FlatIndex } from "../stores/flat.js";
import { HnswIndex } from "../stores/hnsw.js";
import { clusteredVectors } from "./data.js";

const N = Number(process.argv[2] ?? 5000);
const DIMS = 64;
const Q = 100;
const K = 10;
const data = clusteredVectors(N + Q, DIMS);
const records = data.slice(0, N).map((vector, i) => ({ id: `v${i}`, vector }));
const queries = data.slice(N);

const flat = new FlatIndex(DIMS);
await flat.upsert(records);
const hnsw = new HnswIndex(DIMS, { M: 16, efConstruction: 100 });
let t = performance.now();
await hnsw.upsert(records);
const buildMs = performance.now() - t;
console.log(`N=${N} dims=${DIMS} queries=${Q} k=${K}`);
console.log(`HNSW build: ${(buildMs / 1000).toFixed(2)} s  graph: ${JSON.stringify(hnsw.stats())}`);

t = performance.now();
const truth = [];
for (const q of queries) truth.push(new Set((await flat.query(q, K)).map((r) => r.id)));
const flatMs = (performance.now() - t) / Q;

const rows = [{ index: "flat (exact)", efSearch: "-", "recall@10": "1.000", "ms/query": flatMs.toFixed(3) }];
for (const ef of [10, 20, 50, 100, 200]) {
  hnsw.efSearch = ef;
  let hits = 0;
  t = performance.now();
  for (let i = 0; i < Q; i++) for (const r of await hnsw.query(queries[i]!, K)) if (truth[i]!.has(r.id)) hits++;
  rows.push({ index: "hnsw", efSearch: String(ef), "recall@10": (hits / (Q * K)).toFixed(3), "ms/query": ((performance.now() - t) / Q).toFixed(3) });
}
console.table(rows);
