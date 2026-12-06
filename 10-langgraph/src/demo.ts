/** LangGraph walk-through: routing, interrupts + resume, persistence across restarts, time travel, loops. */
import { Command } from "@langchain/langgraph";
import path from "node:path";
import { buildChangeGraph, getInterrupts } from "./change-approval.js";
import { FileCheckpointSaver } from "./file-checkpointer.js";
import { buildReviewLoop, commitMessageReviewer, rulesWriter } from "./review-loop.js";

const file = path.resolve(".checkpoints/demo.json");
const thread = { configurable: { thread_id: `demo-${Date.now()}` } };

console.log("1) High-risk change -> interrupt");
const first = await buildChangeGraph(new FileCheckpointSaver(file)).invoke({ request: "run database migration 042 (add index)", service: "payments" }, thread);
console.log("   interrupt payload:", JSON.stringify(getInterrupts(first)[0]?.value, null, 0));

console.log("\n2) Simulated restart: new graph instance loads the checkpoint file and resumes with approval");
const graph = buildChangeGraph(new FileCheckpointSaver(file));
console.log("   next node waiting:", (await graph.getState(thread)).next);
const done = await graph.invoke(new Command({ resume: { approved: true, reviewer: "dba-on-call", comment: "ok after 18:00" } }), thread);
console.log("   final status:", done.status);
console.log("   log:\n     - " + done.log.join("\n     - "));

console.log("\n3) Time travel: checkpoints for this thread (newest first)");
for await (const s of graph.getStateHistory(thread)) console.log(`   step=${s.metadata?.step} next=${JSON.stringify(s.next)} status=${s.values.status ?? "-"}`);

console.log("\n4) Review loop (evaluator-optimizer)");
const loop = await buildReviewLoop(rulesWriter, commitMessageReviewer).invoke({ task: "Fix rounding of shipping fees" });
console.log("   " + loop.history.join("\n   "));
