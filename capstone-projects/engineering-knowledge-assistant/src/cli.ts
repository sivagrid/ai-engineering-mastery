/** npm run ingest | npm run ask -- "question" | npm run eval */
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { KnowledgeAssistant } from "./assistant.js";

try { process.loadEnvFile(); } catch { /* defaults */ }
const [cmd = "ask", ...rest] = process.argv.slice(2);
const assistant = KnowledgeAssistant.create();

if (cmd === "ingest") {
  const stats = await assistant.ingestDirectory();
  assistant.save();
  console.log("Indexed:", stats);
  console.table(assistant.listDocuments());
} else if (cmd === "ask") {
  if (!(await assistant.load())) await assistant.ingestDirectory();
  const r = await assistant.ask(rest.join(" ") || "What was the root cause of the checkout outage?");
  console.log(`\nA: ${r.answer}\n`);
  for (const c of r.citations) console.log(`  [${c.index}] ${c.title} — ${c.section}${c.page ? ` (page ${c.page})` : ""}`);
  console.log(`\ngrounded=${r.grounding.grounded} abstained=${r.grounding.abstained}`);
} else if (cmd === "eval") {
  await assistant.ingestDirectory();
  const cases = JSON.parse(fs.readFileSync(fileURLToPath(new URL("../data/eval.json", import.meta.url)), "utf8")) as { q: string; doc: string | null; must: string[]; page?: number }[];
  let ok = 0;
  for (const c of cases) {
    const r = await assistant.ask(c.q);
    const pass = c.doc === null
      ? r.grounding.abstained
      : r.citations.some((x) => x.docId === c.doc && (c.page === undefined || x.page === c.page)) && c.must.every((m) => r.answer.toLowerCase().includes(m.toLowerCase())) && r.grounding.grounded;
    if (pass) ok++;
    console.log(`${pass ? "✔" : "✖"} ${c.q}\n   ${r.answer.slice(0, 140)}`);
  }
  console.log(`\n${ok}/${cases.length} passed`);
  process.exitCode = ok === cases.length ? 0 : 1;
} else {
  console.error("usage: tsx src/cli.ts ingest | ask <question> | eval");
}
