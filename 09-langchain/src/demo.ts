/** Walk-through of LangChain.js building blocks. LLM_PROVIDER=anthropic to use Claude. */
import { createOpsAgent } from "./agent.js";
import { analysisChain } from "./chains/basic.js";
import { incidentExtractor } from "./chains/structured.js";
import { createChatModel } from "./model.js";
import { HashingEmbeddings, InMemoryRetriever, ragChain } from "./retrieval.js";
import { FakeToolCallingModel } from "langchain";

try { process.loadEnvFile(); } catch { /* defaults */ }
const live = process.env.LLM_PROVIDER === "anthropic";
console.log(`Mode: ${live ? "Claude via @langchain/anthropic" : "offline fake models"}\n`);

const text = "The payments API migration is delayed two weeks because the vendor SDK lacks idempotency keys. We will ship behind a flag with manual reconciliation.";
console.log("1) RunnableParallel:", await analysisChain(createChatModel(["Payments migration slips 2 weeks; shipping behind a flag with manual reconciliation."])).invoke({ text }));

const json = '{"service":"checkout","severity":"SEV2","summary":"Card payments failing for 12% of users","customerImpact":true}';
console.log("\n2) Structured extraction:", await incidentExtractor(createChatModel([json])).invoke({ report: "Since 14:05 about 12% of card payments in checkout fail with a gateway timeout." }));

const retriever = await InMemoryRetriever.fromTexts(
  [
    { text: "Rollbacks redeploy the last good image and take about four minutes.", source: "deploy.md" },
    { text: "Leaked secrets must be rotated within one hour.", source: "security.md" },
  ],
  new HashingEmbeddings(),
  1,
);
console.log("\n3) RAG chain:", await ragChain(retriever, createChatModel(["A rollback takes about four minutes [1]."])).invoke("How long does a rollback take?"));

const agentModel = live ? createChatModel([]) : new FakeToolCallingModel({ toolCalls: [[{ name: "error_budget", args: { slo: 99.9, errorRatePct: 0.04 }, id: "c1" }], []] });
const result = await createOpsAgent(agentModel).invoke({ messages: [{ role: "user", content: "Our SLO is 99.9% and the error rate is 0.04%. How much error budget is left?" }] });
console.log("\n4) Agent messages:");
for (const m of result.messages) console.log(`   ${m.getType().padEnd(6)} ${typeof m.content === "string" ? m.content.slice(0, 100) : JSON.stringify(m.content).slice(0, 100)}`);
