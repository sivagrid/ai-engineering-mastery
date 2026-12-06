/**
 * npm run cli -- analyze | bugs [file] | review [--diff file.diff] [files...] | explain <file> | tests <file> | docs
 * Exit code 1 from `review` when the verdict is "Request changes" (usable as a CI gate).
 */
import fs from "node:fs";
import { CodeAssistant } from "./assistant.js";

try { process.loadEnvFile(); } catch { /* defaults */ }
const a = CodeAssistant.fromEnv();
const [cmd = "analyze", ...args] = process.argv.slice(2);

switch (cmd) {
  case "analyze": {
    const s = a.analyze();
    console.log(JSON.stringify(s.totals, null, 2));
    console.table(s.files.flatMap((f) => f.functions).map((f) => ({ function: f.className ? `${f.className}.${f.name}` : f.name, file: `${f.file}:${f.line}`, complexity: f.complexity, exported: f.exported })));
    break;
  }
  case "bugs":
    console.table(a.findBugs(args[0]).map((f) => ({ severity: f.severity, at: `${f.file}:${f.line}`, rule: f.rule, message: f.message })));
    break;
  case "review": {
    const i = args.indexOf("--diff");
    const r = await a.review(i >= 0 ? { diff: fs.readFileSync(args[i + 1]!, "utf8") } : args.length ? { files: args } : {});
    console.log(r.markdown);
    process.exitCode = r.verdict === "Request changes" ? 1 : 0;
    break;
  }
  case "explain":
    console.log(await a.explain(args[0] ?? "src/orders.ts"));
    break;
  case "tests": {
    const t = await a.generateTests(args[0] ?? "src/orders.ts");
    console.log(`// ${t.testFile}\n${t.content}`);
    break;
  }
  case "docs":
    console.log(a.generateDocs());
    break;
  default:
    console.error("usage: analyze | bugs [file] | review [--diff f] [files] | explain <file> | tests <file> | docs");
    process.exitCode = 2;
}
