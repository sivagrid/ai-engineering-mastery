import type Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { MODEL } from "../lib/client.js";

export const BugReport = z.object({
  title: z.string(),
  severity: z.enum(["low", "medium", "high", "critical"]),
  component: z.string(),
  steps_to_reproduce: z.array(z.string()),
  customer_impact: z.boolean(),
});

/** Native structured outputs: the response is constrained to the schema and parsed for you. */
export async function run(client: Anthropic) {
  const response = await client.messages.parse({
    model: MODEL(),
    max_tokens: 2048,
    messages: [{ role: "user", content: "Turn this into a bug report: checkout button does nothing on Safari 18 after applying a coupon; customers can't pay." }],
    output_config: { format: zodOutputFormat(BugReport) },
  });
  const report = response.parsed_output;
  if (!report) throw new Error(`Could not parse structured output (stop_reason=${response.stop_reason})`);
  console.log(report);
  return report;
}
