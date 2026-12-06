/**
 * npm run demo   — full run for the first requirement with automatic approvals (prints each stage)
 * npm run eval   — run all sample requirements end-to-end and print evaluation metrics
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DevPlatform } from "./platform.js";

try { process.loadEnvFile(); } catch { /* defaults */ }
const requirements = JSON.parse(fs.readFileSync(fileURLToPath(new URL("../data/requirements.json", import.meta.url)), "utf8")) as { id: string; requirement: string }[];
const cmd = process.argv[2] ?? "demo";

if (cmd === "demo") {
  const platform = DevPlatform.fromEnv();
  const req = requirements[0]!;
  console.log(`Requirement: ${req.requirement}\n`);
  let s = await platform.start(req.requirement);
  console.log(`[${s.runId}] waiting for: ${s.waitingFor}`);
  const pending = s.pending as { architecture: { endpoints: { method: string; path: string }[] } };
  console.log("  proposed endpoints:", pending.architecture.endpoints.map((e) => `${e.method} ${e.path}`).join(", "));
  s = await platform.approve(s.runId, { approved: true, reviewer: "tech-lead", comment: "LGTM" });
  console.log(`[${s.runId}] after build+review: waiting for ${s.waitingFor}, iterations=${s.iteration}`);
  for (const line of fs.readFileSync(path.join(platform.runsDir, s.runId, "log.jsonl"), "utf8").trim().split("\n")) {
    const e = JSON.parse(line);
    console.log(`  ${e.node.padEnd(10)} ${String(e.ms).padStart(4)}ms  ${e.message.slice(0, 110)}`);
  }
  s = await platform.approve(s.runId, { approved: true, reviewer: "release-manager" });
  console.log(`\n[${s.runId}] status=${s.status}; workspace: ${path.join(platform.runsDir, s.runId, "workspace")}`);
  console.log(await platform.evaluate(s.runId));
} else if (cmd === "eval") {
  const platform = new DevPlatform(fs.mkdtempSync(path.join(os.tmpdir(), "mad-eval-")));
  const rows = [];
  for (const r of requirements) {
    let s = await platform.start(r.requirement, `eval-${r.id}`);
    s = await platform.approve(s.runId, { approved: true, reviewer: "eval" });
    s = await platform.approve(s.runId, { approved: true, reviewer: "eval" });
    const e = await platform.evaluate(s.runId);
    rows.push({ requirement: r.id, status: e.status, storiesCovered: `${e.storiesCoveredPct}%`, criteriaCovered: `${e.criteriaCoveredPct}%`, openBlocking: e.openBlockingFindings, iterations: e.iterations, artifacts: e.artifacts, agentCalls: e.agentCalls });
  }
  console.table(rows);
}
