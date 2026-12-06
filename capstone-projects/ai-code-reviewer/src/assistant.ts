import fs from "node:fs";
import path from "node:path";
import { findBugs, type Finding } from "./analysis/bugs.js";
import { analyzeFile, analyzeRepo, safeResolve, type RepoSummary } from "./analysis/repo.js";
import { generateDocs, generateTestScaffold } from "./generate/generators.js";
import { createCodeModel, type CodeModel } from "./llm/code-model.js";
import { parseUnifiedDiff } from "./review/diff.js";

export interface ReviewReport {
  verdict: "Approve" | "Approve with nits" | "Request changes";
  summary: string[];
  findings: Finding[];
  markdown: string;
}

/**
 * Facade over analysis, review and generation. Shared by the REST API, the CLI and the MCP server,
 * so every surface behaves identically. All paths are confined to the repository root.
 */
export class CodeAssistant {
  constructor(readonly root: string, readonly model: CodeModel = createCodeModel()) {
    if (!fs.existsSync(root)) throw new Error(`REPO_ROOT not found: ${root}`);
  }

  static fromEnv(env: NodeJS.ProcessEnv = process.env): CodeAssistant {
    return new CodeAssistant(path.resolve(env.REPO_ROOT ?? "sample-repo"), createCodeModel(env));
  }

  analyze(): RepoSummary {
    return analyzeRepo(this.root);
  }

  findBugs(relFile?: string): Finding[] {
    const files = relFile ? [relFile] : this.analyze().files.map((f) => f.file);
    return files.flatMap((f) => findBugs(safeResolve(this.root, f), f.replace(/\\/g, "/")));
  }

  async explain(relFile: string): Promise<string> {
    const full = safeResolve(this.root, relFile);
    return this.model.explain(analyzeFile(this.root, full), fs.readFileSync(full, "utf8"));
  }

  async generateTests(relFile: string): Promise<{ testFile: string; content: string }> {
    const full = safeResolve(this.root, relFile);
    const info = analyzeFile(this.root, full);
    const scaffold = generateTestScaffold(info);
    const content = await this.model.writeTests(info, fs.readFileSync(full, "utf8"), scaffold);
    return { testFile: `test/${path.posix.basename(info.file).replace(/\.ts$/, ".test.ts")}`, content };
  }

  generateDocs(): string {
    return generateDocs(this.analyze());
  }

  /** Review whole files, or only the lines changed in a unified diff. */
  async review(input: { files?: string[]; diff?: string }): Promise<ReviewReport> {
    const targets = input.diff
      ? parseUnifiedDiff(input.diff).map((c) => ({ file: c.file, changed: c.addedLines }))
      : (input.files ?? this.analyze().files.map((f) => f.file)).map((file) => ({ file, changed: undefined as Set<number> | undefined }));
    const all: Finding[] = [];
    const summary: string[] = [];
    for (const t of targets) {
      const full = safeResolve(this.root, t.file);
      let statics = findBugs(full, t.file);
      if (t.changed) statics = statics.filter((f) => t.changed!.has(f.line));
      const llm = await this.model.review(t.file, fs.readFileSync(full, "utf8"), statics, t.changed ? [...t.changed] : undefined);
      all.push(...statics, ...llm.findings);
      summary.push(llm.summary);
    }
    const verdict = all.some((f) => f.severity === "blocker") ? "Request changes" : all.length ? "Approve with nits" : "Approve";
    return { verdict, summary, findings: all, markdown: renderReview(verdict, all, summary) };
  }
}

export function renderReview(verdict: string, findings: Finding[], summary: string[]): string {
  const rows = findings.map((f) => `| ${f.severity} | \`${f.file}:${f.line}\` | ${f.rule} | ${f.message} | ${f.suggestion} | ${f.source} |`);
  return [
    `## AI code review — **${verdict}**`,
    "",
    ...summary.map((s) => `- ${s}`),
    "",
    findings.length ? "| Severity | Location | Rule | Problem | Suggestion | Source |\n|---|---|---|---|---|---|\n" + rows.join("\n") : "_No findings._",
  ].join("\n");
}
