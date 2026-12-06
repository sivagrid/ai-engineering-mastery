import type Anthropic from "@anthropic-ai/sdk";
import { MODEL, textOf } from "../lib/client.js";

/** The simplest call: system prompt + one user message. Always check stop_reason before using content. */
export async function run(client: Anthropic) {
  const response = await client.messages.create({
    model: MODEL(),
    max_tokens: 1024,
    system: "You are a concise senior TypeScript reviewer. Answer in at most three sentences.",
    output_config: { effort: "low" }, // cheap & fast for a simple question
    messages: [{ role: "user", content: "When should I use `unknown` instead of `any` in TypeScript?" }],
  });
  if (response.stop_reason === "refusal") throw new Error("Model declined the request");
  if (response.stop_reason === "max_tokens") console.warn("Output was truncated — raise max_tokens");
  const text = textOf(response);
  console.log(text);
  console.log("usage:", response.usage.input_tokens, "in /", response.usage.output_tokens, "out | stop:", response.stop_reason);
  return { text, stopReason: response.stop_reason, usage: response.usage };
}
