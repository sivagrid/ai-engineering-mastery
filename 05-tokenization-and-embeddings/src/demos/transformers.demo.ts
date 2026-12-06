// Requires: npm i @huggingface/transformers   (downloads ~25 MB model on first run)
import { TransformersEmbedder } from "../embedders.js";
import { cosine } from "../similarity.js";

const e = new TransformersEmbedder();
const pairs: [string, string][] = [
  ["undo the last release", "roll back a failed deployment"],
  ["undo the last release", "configure single sign-on"],
  ["The car is fast", "The automobile is quick"],
];
const flat = pairs.flat();
const v = await e.embed(flat);
pairs.forEach(([a, b], i) => console.log(`${cosine(v[2 * i]!, v[2 * i + 1]!).toFixed(3)}  "${a}" vs "${b}"`));
