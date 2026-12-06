/** Incident-investigation agent. LLM_PROVIDER=anthropic to let Claude drive; APPROVE=no to see a rejected action. */
import { createInterface } from "node:readline/promises";
import { Agent } from "./agent.js";
import { createModel, SRE_SYSTEM_PROMPT } from "./factory.js";
import { NoteStore } from "./memory.js";
import { createIncidentTools } from "./tools/incident-tools.js";
import type { ApprovalPolicy } from "./tools/registry.js";

try { process.loadEnvFile(); } catch { /* defaults */ }
const interactive = process.stdin.isTTY && process.env.APPROVE === undefined;
const approve: ApprovalPolicy = async ({ name, input }) => {
  if (!interactive) return process.env.APPROVE === "no" ? { approved: false, reason: "operator declined" } : { approved: true };
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`\n  APPROVAL NEEDED: ${name} ${JSON.stringify(input)}\n  Approve? [y/N] `);
  rl.close();
  return answer.trim().toLowerCase().startsWith("y") ? { approved: true } : { approved: false, reason: "operator declined" };
};

const posted: string[] = [];
const agent = new Agent({
  model: createModel(),
  tools: createIncidentTools(posted),
  systemPrompt: SRE_SYSTEM_PROMPT,
  approve,
  memory: new NoteStore(".agent-memory/notes.json"),
  onEvent: (e) => {
    if (e.type === "model" && e.text) console.log(`  🤖 ${e.text}`);
    if (e.type === "tool") console.log(`  🔧 ${e.name}(${JSON.stringify(e.input)}) -> ${e.output.slice(0, 110)}${e.isError ? " [error]" : ""}`);
    if (e.type === "approval") console.log(`  ✋ approval ${e.name}: ${e.approved ? "granted" : "rejected"}`);
    if (e.type === "guardrail") console.log(`  🛡️ ${e.kind}: ${e.detail}`);
  },
});

const task = process.argv.slice(2).join(" ") || "Checkout is throwing errors for customers since this morning. Investigate and recommend an action. Reporter: jane.doe@example.com";
console.log(`Task: ${task}\n`);
const result = await agent.run(task);
console.log(`\nStatus: ${result.status} | steps: ${result.steps} | tool calls: ${result.toolCalls} | tokens: ${result.usage.inputTokens}+${result.usage.outputTokens}`);
console.log(`\nAnswer:\n${result.answer}`);
if (posted.length) console.log(`\nPosted notes:\n  ${posted.join("\n  ")}`);
