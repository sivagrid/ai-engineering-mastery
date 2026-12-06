import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { createAgent, tool } from "langchain";
import { z } from "zod";

/** Tools are typed with Zod; the description tells the model WHEN to use the tool. */
export const lookupService = tool(
  async ({ service }) => {
    const owners: Record<string, string> = { payments: "team-billing (oncall: @maria)", search: "team-discovery (oncall: @li)" };
    return owners[service.toLowerCase()] ?? `No owner registered for "${service}"`;
  },
  { name: "lookup_service_owner", description: "Find the owning team and on-call for a service. Use when asked who owns or is on call for a service.", schema: z.object({ service: z.string().describe("service name, e.g. payments") }) },
);

export const errorBudget = tool(
  async ({ slo, errorRatePct }) => {
    const budget = 100 - slo;
    const remaining = Math.max(0, budget - errorRatePct);
    return JSON.stringify({ budgetPct: Number(budget.toFixed(3)), remainingPct: Number(remaining.toFixed(3)), exhausted: remaining === 0 });
  },
  { name: "error_budget", description: "Compute the remaining error budget given an SLO percentage and the current error rate percentage.", schema: z.object({ slo: z.number().min(0).max(100), errorRatePct: z.number().min(0) }) },
);

/** LangChain v1 `createAgent` builds a tool-calling agent loop (on top of LangGraph). */
export function createOpsAgent(model: BaseChatModel) {
  return createAgent({ model, tools: [lookupService, errorBudget], systemPrompt: "You are an SRE assistant. Use tools for facts; never guess owners or numbers." });
}
