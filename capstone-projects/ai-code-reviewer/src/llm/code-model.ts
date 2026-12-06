import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { Finding } from "../analysis/bugs.js";
import type { FileInfo } from "../analysis/repo.js";

/** What the assistant needs from a model. Mock = deterministic templates from static analysis; Claude = real reasoning. */
export interface CodeModel {
  readonly name: string;
  review(file: string, code: string, staticFindings: Finding[], changedLines?: number[]): Promise<{ summary: string; findings: Finding[] }>;
  explain(file: FileInfo, code: string): Promise<string>;
  writeTests(file: FileInfo, code: string, scaffold: string): Promise<string>;
}

export class TemplateCodeModel implements CodeModel {
  readonly name = "template";
  async review(file: string, _code: string, staticFindings: Finding[]) {
    const blockers = staticFindings.filter((f) => f.severity === "blocker").length;
    const verdict = blockers ? "Request changes" : staticFindings.length ? "Approve with nits" : "Approve";
    return { summary: `${file}: ${staticFindings.length} finding(s), ${blockers} blocker(s). Verdict: ${verdict}.`, findings: [] };
  }
  async explain(file: FileInfo) {
    const fns = file.functions.map((f) => `- \`${f.className ? `${f.className}.` : ""}${f.name}\` (line ${f.line}${f.async ? ", async" : ""}, complexity ${f.complexity})${f.doc ? ` — ${f.doc}` : ""}`);
    return [
      `**${file.file}** — ${file.loc} lines, ${file.functions.length} function(s), ${file.classes.length} class(es).`,
      file.imports.length ? `Imports: ${file.imports.join(", ")}.` : "No imports.",
      file.exports.length ? `Exports: ${file.exports.join(", ")}.` : "No exports.",
      "",
      ...fns,
      ...(file.todos.length ? ["", "Open TODOs:", ...file.todos.map((t) => `- line ${t.line}: ${t.text}`)] : []),
    ].join("\n");
  }
  async writeTests(_file: FileInfo, _code: string, scaffold: string) {
    return scaffold;
  }
}

const ReviewSchema = z.object({
  summary: z.string(),
  findings: z.array(z.object({ line: z.number().int(), severity: z.enum(["blocker", "major", "minor"]), rule: z.string(), message: z.string(), suggestion: z.string() })),
});

export class ClaudeCodeModel implements CodeModel {
  readonly name: string;
  constructor(private readonly client: Anthropic, private readonly model = "claude-opus-5-5") {
    this.name = `claude:${model}`;
  }

  async review(file: string, code: string, staticFindings: Finding[], changedLines?: number[]) {
    const res = await this.client.messages.parse({
      model: this.model,
      max_tokens: 8000,
      output_config: { effort: "medium", format: zodOutputFormat(ReviewSchema) },
      system:
        "You are a senior TypeScript reviewer. Report only real problems: correctness, security, error handling, concurrency, missing tests. No style nits. Do not repeat findings already reported by static analysis.",
      messages: [
        {
          role: "user",
          content: `<file path="${file}">\n${code}\n</file>\n<static_findings>${JSON.stringify(staticFindings.map((f) => ({ line: f.line, rule: f.rule })))}</static_findings>${changedLines ? `\n<changed_lines>${changedLines.join(",")}</changed_lines>\nFocus on the changed lines and their direct impact.` : ""}`,
        },
      ],
    });
    const parsed = res.parsed_output;
    if (!parsed) return { summary: `Model review unavailable (stop_reason=${res.stop_reason})`, findings: [] };
    return { summary: parsed.summary, findings: parsed.findings.map((f) => ({ ...f, file, source: "llm" as const })) };
  }

  private async text(system: string, content: string, maxTokens = 4000): Promise<string> {
    const res = await this.client.messages.create({ model: this.model, max_tokens: maxTokens, output_config: { effort: "low" }, system, messages: [{ role: "user", content }] });
    return res.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("");
  }

  explain(file: FileInfo, code: string) {
    return this.text("Explain this file to a new team member: purpose, main flows, important invariants, risks. Under 250 words, Markdown.", `<file path="${file.file}">\n${code}\n</file>`);
  }

  async writeTests(file: FileInfo, code: string, scaffold: string) {
    const out = await this.text(
      "Write a complete Vitest test file for the code. Keep the scaffold's imports and describe blocks; replace it.todo entries with real tests where behaviour is clear from the code. Do not test private details. Output only TypeScript.",
      `<file path="${file.file}">\n${code}\n</file>\n<scaffold>\n${scaffold}\n</scaffold>`,
      8000,
    );
    return out.replace(/^```(?:ts|typescript)?\n|```\s*$/g, "");
  }
}

export function createCodeModel(env: NodeJS.ProcessEnv = process.env): CodeModel {
  if (env.LLM_PROVIDER === "anthropic") {
    if (!env.ANTHROPIC_API_KEY) throw new Error("LLM_PROVIDER=anthropic requires ANTHROPIC_API_KEY");
    return new ClaudeCodeModel(new Anthropic({ apiKey: env.ANTHROPIC_API_KEY }), env.ANTHROPIC_MODEL || "claude-opus-5-5");
  }
  return new TemplateCodeModel();
}
