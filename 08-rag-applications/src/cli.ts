/** Ask one question from the command line: npm run ask -- "How do I roll back a deployment?" */
import { loadConfig } from "./rag/config.js";
import { RagPipeline } from "./rag/pipeline.js";

try { process.loadEnvFile(); } catch { /* defaults */ }
const question = process.argv.slice(2).join(" ") || "How do I roll back a deployment?";
const rag = RagPipeline.fromConfig(loadConfig());
console.log("Indexed:", await rag.ingestDirectory());
const r = await rag.ask(question);
console.log(`\nQ: ${r.question}\nA: ${r.answer}\n`);
for (const c of r.citations) console.log(`  [${c.index}] ${c.title} › ${c.section.split(" > ").pop()} (${c.chunkId})`);
console.log(`\ngrounded=${r.grounding.grounded} abstained=${r.grounding.abstained} retrieval=${r.latencyMs.retrieval}ms generation=${r.latencyMs.generation}ms`);
