import type Anthropic from "@anthropic-ai/sdk";
import { MODEL } from "../lib/client.js";

/** Stream tokens as they are generated (lower perceived latency), then get the assembled final message. */
export async function run(client: Anthropic) {
  const stream = client.messages.stream({
    model: MODEL(),
    max_tokens: 2048,
    messages: [{ role: "user", content: "Explain server-sent events to a backend engineer in one paragraph." }],
  });
  let chunks = 0;
  stream.on("text", (delta) => {
    chunks++;
    process.stdout.write(delta);
  });
  const final = await stream.finalMessage();
  process.stdout.write("\n");
  console.log(`(${chunks} text deltas, stop_reason=${final.stop_reason})`);
  return { chunks, final };
}
