import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { Artifact, ArchitectureDoc, Plan, QaReport, Review, type Finding } from "../schemas.js";
import type { AgentTeam } from "./team.js";

/**
 * Each role is one Claude call with a focused system prompt and a Zod-validated structured output.
 * The orchestration (graph) is identical for the template team and this team.
 */
export class ClaudeTeam implements AgentTeam {
  readonly name: string;
  constructor(private readonly client: Anthropic, private readonly model = "claude-opus-5-5") {
    this.name = `claude:${model}`;
  }

  private async call<T extends z.ZodType>(role: string, schema: T, content: string, effort: "low" | "medium" | "high" = "medium"): Promise<z.infer<T>> {
    const stream = this.client.messages.stream({
      model: this.model,
      max_tokens: 32000,
      output_config: { effort, format: zodOutputFormat(schema) },
      system: role,
      messages: [{ role: "user", content }],
    });
    const final = await stream.finalMessage();
    if (final.stop_reason === "refusal" || final.stop_reason === "max_tokens") throw new Error(`Agent call ended with stop_reason=${final.stop_reason}`);
    const text = final.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("");
    return schema.parse(JSON.parse(text));
  }

  plan(requirement: string) {
    return this.call("You are a product planner. Split the requirement into small user stories (ids S1, S2, ...) with testable acceptance criteria.", Plan, `<requirement>${requirement}</requirement>`, "low");
  }
  architect(requirement: string, plan: z.infer<typeof Plan>, feedback?: string) {
    return this.call(
      "You are a software architect. Design one entity, REST endpoints (one per story, storyId set), UI components (one per story) and key decisions for a TypeScript Express API + framework-free TS UI.",
      ArchitectureDoc,
      `<requirement>${requirement}</requirement>\n<plan>${JSON.stringify(plan)}</plan>${feedback ? `\n<reviewer_feedback>${feedback}</reviewer_feedback>` : ""}`,
    );
  }
  async frontend(arch: z.infer<typeof ArchitectureDoc>, findings: Finding[]) {
    const r = await this.call(
      "You are a frontend engineer. Produce web/src/api.ts (typed fetch client) and one file per component under web/src/components/<Name>.ts exporting render<Name>(): string. Escape user data. owner must be 'frontend'.",
      z.object({ artifacts: z.array(Artifact) }),
      `<architecture>${JSON.stringify(arch)}</architecture>\n<review_findings>${JSON.stringify(findings.filter((f) => f.owner === "frontend"))}</review_findings>`,
    );
    return r.artifacts;
  }
  async backend(arch: z.infer<typeof ArchitectureDoc>, findings: Finding[]) {
    const r = await this.call(
      "You are a backend engineer. Produce api/src/<plural>.schema.ts (Zod) and api/src/<plural>.routes.ts (Express Router named `router`, registered as router.<method>(\"<path>\", ...)). Validate bodies with the schema and return 400; return 404 for unknown ids. owner must be 'backend'.",
      z.object({ artifacts: z.array(Artifact) }),
      `<architecture>${JSON.stringify(arch)}</architecture>\n<review_findings>${JSON.stringify(findings.filter((f) => f.owner === "backend"))}</review_findings>`,
    );
    return r.artifacts;
  }
  async qa(plan: z.infer<typeof Plan>, arch: z.infer<typeof ArchitectureDoc>, artifacts: z.infer<typeof Artifact>[]) {
    const r = await this.call(
      "You are a QA engineer. Write a Vitest file api/test/<plural>.test.ts with one test per acceptance criterion (test names start with the story id), and a coverage report mapping criteria to test names; list criteria you could not test under missing. owner 'qa'.",
      z.object({ report: QaReport, artifacts: z.array(Artifact) }),
      `<plan>${JSON.stringify(plan)}</plan>\n<architecture>${JSON.stringify(arch)}</architecture>\n<code>${JSON.stringify(artifacts)}</code>`,
    );
    return r;
  }
  review(plan: z.infer<typeof Plan>, arch: z.infer<typeof ArchitectureDoc>, artifacts: z.infer<typeof Artifact>[], qa: z.infer<typeof QaReport>, iteration: number) {
    return this.call(
      `You are a strict code reviewer. Check every endpoint is implemented, inputs are validated, components exist, acceptance criteria are tested, and there are no security issues. Set owner to the agent who must fix each finding. approved=true only if there are no blocker/major findings. iteration=${iteration}.`,
      Review,
      `<plan>${JSON.stringify(plan)}</plan>\n<architecture>${JSON.stringify(arch)}</architecture>\n<artifacts>${JSON.stringify(artifacts)}</artifacts>\n<qa>${JSON.stringify(qa)}</qa>`,
      "high",
    );
  }
}
