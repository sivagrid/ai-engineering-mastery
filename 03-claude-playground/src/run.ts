/** Usage: npm run example -- 03   |   npm run examples:all   (LLM_PROVIDER=anthropic for real calls) */
import { createClient, isLive, loadEnv } from "./lib/client.js";

loadEnv();
const names = ["01-basic-message", "02-streaming", "03-tool-use", "04-tool-runner", "05-structured-output", "06-prompt-caching", "07-token-counting", "08-documents-citations", "09-errors-retries"];
const arg = process.argv[2] ?? "01";
const selected = arg === "all" ? names : names.filter((n) => n.startsWith(arg.padStart(2, "0")));
if (!selected.length) {
  console.error(`Unknown example "${arg}". Available:\n  ${names.join("\n  ")}`);
  process.exit(1);
}
console.log(`Mode: ${isLive() ? "LIVE Claude API" : "offline mock (set LLM_PROVIDER=anthropic for real calls)"}\n`);
for (const name of selected) {
  console.log(`\n=== ${name} ${"=".repeat(50 - name.length)}`);
  const mod = (await import(`./examples/${name}.js`)) as { run: (c: ReturnType<typeof createClient>) => Promise<unknown> };
  await mod.run(createClient());
}
