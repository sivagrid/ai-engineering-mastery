import type Anthropic from "@anthropic-ai/sdk";
import { MODEL } from "../lib/client.js";
import { estimateCostUsd } from "../lib/pricing.js";

/**
 * Prompt caching: mark the end of a large, STABLE prefix with cache_control. The first call writes the cache,
 * later calls with the identical prefix read it at ~10% of the input price.
 * Caching is a prefix match (tools -> system -> messages); any byte change before the breakpoint invalidates it.
 */
export async function run(client: Anthropic) {
  const handbook = "ENGINEERING HANDBOOK\n" + Array.from({ length: 300 }, (_, i) => `Rule ${i + 1}: All services must expose /health and structured JSON logs with request IDs.`).join("\n");
  const ask = (question: string) =>
    client.messages.create({
      model: MODEL(),
      max_tokens: 1024,
      system: [
        { type: "text", text: "You answer questions using the engineering handbook." },
        { type: "text", text: handbook, cache_control: { type: "ephemeral" } },
      ],
      messages: [{ role: "user", content: question }], // volatile content AFTER the breakpoint
    });
  const results = [];
  for (const q of ["What must every service expose?", "What format should logs use?"]) {
    const r = await ask(q);
    const u = r.usage;
    console.log(`${q}\n  cache write: ${u.cache_creation_input_tokens ?? 0}  cache read: ${u.cache_read_input_tokens ?? 0}  uncached input: ${u.input_tokens}  est. cost $${estimateCostUsd(MODEL(), u).toFixed(5)}`);
    results.push(u);
  }
  return results;
}
