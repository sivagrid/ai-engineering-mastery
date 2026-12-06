import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { createEmbedder } from "../embedders.js";
import { cosine, topK } from "../similarity.js";
import { TfidfVectorizer } from "../tfidf.js";

try { process.loadEnvFile(); } catch { /* defaults */ }
const items: { topic: string; text: string }[] = JSON.parse(fs.readFileSync(fileURLToPath(new URL("../../data/sentences.json", import.meta.url)), "utf8"));
const texts = items.map((i) => i.text);
const embedder = createEmbedder();
const vectors = await embedder.embed(texts);
const tfidf = new TfidfVectorizer().fit(texts);
const sparse = texts.map((t) => tfidf.transform(t));

console.log(`Embedder: ${embedder.name} (${embedder.dimensions} dims); TF-IDF vocab: ${tfidf.vocabularySize}\n`);
console.log("Cosine similarity matrix (embedder):");
console.log("      " + items.map((_, j) => `s${j}`.padStart(6)).join(""));
vectors.forEach((v, i) => console.log(`s${i}`.padEnd(6) + vectors.map((w) => cosine(v, w).toFixed(2).padStart(6)).join("") + `  ${items[i]!.topic}`));

for (const query of ["undo the last release", "login problems with two factor", "speed up slow SQL"]) {
  const [q] = await embedder.embed([query]);
  const hits = topK(q!, vectors, 3).map((h) => `${h.score.toFixed(2)} ${texts[h.index]}`);
  const lex = topK(tfidf.transform(query), sparse, 1)[0]!;
  console.log(`\nQuery: "${query}"\n  embedder top-3:\n    ${hits.join("\n    ")}\n  tf-idf top-1: ${lex.score.toFixed(2)} ${texts[lex.index]}`);
}
