import path from "node:path";
import { fileURLToPath } from "node:url";
import { isReadOnly, loadAgents, parallelReviewCommands, toCliAgentsJson, tools, validateAgents } from "./agents.js";

const dir = path.resolve(process.env.AGENTS_DIR ?? fileURLToPath(new URL("../.claude/agents", import.meta.url)));
const agents = loadAgents(dir);
const cmd = process.argv[2] ?? "list";

if (cmd === "list") {
  console.table(agents.map((a) => ({ name: a.name, model: a.fields.model ?? "(default)", tools: tools(a).join(",") || "(all)", readOnly: isReadOnly(a) })));
} else if (cmd === "json") {
  console.log(JSON.stringify(toCliAgentsJson(agents), null, 2));
} else if (cmd === "validate") {
  const errors = validateAgents(agents);
  errors.forEach((e) => console.log(`✖ ${e}`));
  console.log(errors.length ? `${errors.length} error(s)` : `${agents.length} agents valid`);
  process.exit(errors.length ? 1 : 0);
} else if (cmd === "parallel-review") {
  const commands = parallelReviewCommands(agents, ["code-reviewer", "security-auditor", "migration-reviewer"]);
  console.log("# Run these in parallel (each reviewer gets a fresh context), then merge the JSON files:\n");
  commands.forEach((c) => console.log(c.length > 220 ? c.slice(0, 220) + " ..." : c));
  if (!process.argv.includes("--dry-run")) console.log("\n(This CLI only prints commands; run them in your shell or CI.)");
} else {
  console.error("usage: tsx src/cli.ts list|json|validate|parallel-review");
  process.exit(2);
}
