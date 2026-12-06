import type Anthropic from "@anthropic-ai/sdk";
import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { MODEL } from "../lib/client.js";

/** The SDK's (beta) Tool Runner drives the loop for you; tools are typed with Zod. */
export async function run(client: Anthropic) {
  const calls: string[] = [];
  const calculator = betaZodTool({
    name: "calculator",
    description: "Evaluate a basic arithmetic expression with + - * / and parentheses.",
    inputSchema: z.object({ expression: z.string().describe("e.g. (12 + 30) * 2") }),
    run: async ({ expression }) => {
      if (!/^[\d\s+\-*/().]+$/.test(expression)) return "Error: only numbers and + - * / ( ) are allowed";
      calls.push(expression);
      return String(Function(`"use strict"; return (${expression});`)());
    },
  });
  const final = await client.beta.messages.toolRunner({
    model: MODEL(),
    max_tokens: 4096,
    tools: [calculator],
    messages: [{ role: "user", content: "Use the calculator: what is (1234 + 5678) * 3?" }],
  });
  const text = final.content.filter((b) => b.type === "text").map((b) => ("text" in b ? b.text : "")).join("");
  console.log("calculator calls:", calls);
  console.log("final:", text);
  return { calls, text };
}
