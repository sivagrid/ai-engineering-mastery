import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { decode, encode, trainBpe, Vocabulary } from "../bpe.js";

const corpus = fs.readFileSync(fileURLToPath(new URL("../../data/corpus.txt", import.meta.url)), "utf8");
for (const merges of [0, 50, 200]) {
  const model = trainBpe(corpus, merges);
  const text = "Redeploying the tested deployment";
  const tokens = encode(model, text);
  console.log(`\nmerges=${merges} vocab=${model.vocab.length}`);
  console.log(`  tokens (${tokens.length}): ${tokens.join(" | ")}`);
  console.log(`  ids: ${new Vocabulary(model.vocab).ids(tokens).join(" ")}`);
  console.log(`  decoded: ${decode(tokens)}`);
}
const model = trainBpe(corpus, 200);
console.log("\nFirst 15 merges learned:", model.merges.slice(0, 15).map(([a, b]) => `${a}+${b}`).join(", "));
