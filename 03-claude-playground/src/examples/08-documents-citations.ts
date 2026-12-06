import type Anthropic from "@anthropic-ai/sdk";
import { MODEL } from "../lib/client.js";

/**
 * Send a document and ask for citations. Plain-text documents cite by character range;
 * PDFs (media_type application/pdf, base64) cite by page.
 */
export async function run(client: Anthropic) {
  const policy = "Refunds are available within 30 days of purchase. Digital goods are refundable only if not downloaded. Shipping fees are non-refundable.";
  const response = await client.messages.create({
    model: MODEL(),
    max_tokens: 1024,
    messages: [
      {
        role: "user",
        content: [
          { type: "document", source: { type: "text", media_type: "text/plain", data: policy }, title: "Refund policy", citations: { enabled: true } },
          { type: "text", text: "How long do customers have to request a refund?" },
        ],
      },
    ],
  });
  const cited: string[] = [];
  for (const block of response.content) {
    if (block.type !== "text") continue;
    process.stdout.write(block.text);
    for (const c of block.citations ?? []) cited.push(c.cited_text);
  }
  console.log("\ncitations:", cited);
  return { cited };
}
