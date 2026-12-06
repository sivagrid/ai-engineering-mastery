import type Anthropic from "@anthropic-ai/sdk";
import { MODEL } from "../lib/client.js";
import { PRICES } from "../lib/pricing.js";

/** Count tokens BEFORE sending (free endpoint) to enforce budgets and estimate cost. Never use another vendor's tokenizer. */
export async function run(client: Anthropic) {
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: "Summarise the attached incident report in five bullet points. ".repeat(20) }];
  const { input_tokens } = await client.messages.countTokens({ model: MODEL(), messages, system: "You are an SRE." });
  const price = PRICES[MODEL()] ?? PRICES["claude-opus-5-5"]!;
  const estimate = (input_tokens * price.input + 500 * price.output) / 1_000_000;
  console.log(`input tokens: ${input_tokens}; est. cost with ~500 output tokens on ${MODEL()}: $${estimate.toFixed(5)}`);
  const budget = 5_000;
  if (input_tokens > budget) throw new Error(`Prompt exceeds budget (${input_tokens} > ${budget})`);
  return { inputTokens: input_tokens, estimate };
}
