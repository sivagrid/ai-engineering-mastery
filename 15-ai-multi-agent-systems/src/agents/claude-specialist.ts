import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { estimateTokens, type CostMeter, type Finding, type Specialist } from "../types.js";

const Findings = z.array(z.object({ issue: z.string(), severity: z.enum(["high", "medium", "low"]), evidence: z.string() }));

/** A specialist backed by Claude: same interface as the rule-based one, so every pattern works with either. */
export class ClaudeSpecialist implements Specialist {
  constructor(
    readonly name: string,
    private readonly focus: string,
    private readonly allowedIssues: string[],
    private readonly client = new Anthropic(),
    private readonly model = process.env.ANTHROPIC_MODEL || "claude-haiku-5-5",
  ) {}

  async review(code: string, context: Finding[], meter: CostMeter): Promise<Finding[]> {
    const res = await this.client.messages.create({
      model: this.model,
      max_tokens: 2000,
      output_config: { effort: "low" },
      system: `You are a ${this.name} code reviewer. Focus only on: ${this.focus}. Report only issues from this list: ${this.allowedIssues.join(", ")}. Return ONLY a JSON array of {"issue","severity","evidence"}; [] if none. Do not repeat issues already reported by others.`,
      messages: [{ role: "user", content: `<already_reported>${JSON.stringify(context.map((f) => f.issue))}</already_reported>\n<code>\n${code}\n</code>` }],
    });
    meter.add(this.name, res.usage.input_tokens + res.usage.output_tokens || estimateTokens(code));
    const text = res.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("");
    const json = text.match(/\[[\s\S]*\]/)?.[0] ?? "[]";
    const parsed = Findings.safeParse(JSON.parse(json));
    if (!parsed.success) return [];
    return parsed.data.filter((f) => this.allowedIssues.includes(f.issue)).map((f) => ({ ...f, agent: this.name }));
  }
}
