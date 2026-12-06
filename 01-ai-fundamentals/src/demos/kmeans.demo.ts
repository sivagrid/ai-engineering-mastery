import { makeBlobs } from "../data/datasets.js";
import { elbow, kMeans } from "../models/kmeans.js";

const ds = makeBlobs(60, [[0, 0], [5, 5], [0, 5], [5, 0]], 0.8);
console.log("=== k-means on 4 Gaussian blobs ===\nElbow curve (look for the bend):");
for (const { k, inertia } of elbow(ds.X, 8)) console.log(`  k=${k}  inertia=${inertia.toFixed(1).padStart(8)}  ${"#".repeat(Math.round(inertia / 40))}`);
const r = kMeans(ds.X, 4);
console.log(`\nk=4 converged in ${r.iterations} iterations; centroids:`);
r.centroids.forEach((c, i) => console.log(`  cluster ${i}: (${c.map((v) => v.toFixed(2)).join(", ")})  size=${r.labels.filter((l) => l === i).length}`));
