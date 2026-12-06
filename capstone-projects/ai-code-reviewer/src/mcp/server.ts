import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { CodeAssistant } from "../assistant.js";

const ok = (text: string, structured?: Record<string, unknown>) => ({ content: [{ type: "text" as const, text }], ...(structured ? { structuredContent: structured } : {}) });
const fail = (e: unknown) => ({ isError: true, content: [{ type: "text" as const, text: (e as Error).message }] });

/** Exposes the assistant to Claude Code / Claude Desktop / any MCP host. All tools are read-only. */
export function createCodeAssistantServer(assistant: CodeAssistant): McpServer {
  const server = new McpServer({ name: "code-assistant", version: "1.0.0" });
  const ro = { readOnlyHint: true, openWorldHint: false };

  server.registerTool("analyze_repo", { title: "Analyze repository", description: "Summarise the repository: files, functions, complexity hot spots, module dependencies. Use first when working in an unfamiliar repo.", inputSchema: {}, annotations: ro }, async () => {
    const s = assistant.analyze();
    const hot = s.files.flatMap((f) => f.functions).sort((a, b) => b.complexity - a.complexity).slice(0, 5).map((f) => `${f.file}:${f.line} ${f.name} (complexity ${f.complexity})`);
    return ok(`Files: ${s.totals.files}, LOC: ${s.totals.loc}, functions: ${s.totals.functions} (exported ${s.totals.exported}), avg complexity ${s.totals.avgComplexity}\nHot spots:\n${hot.join("\n")}`, { totals: s.totals, dependencyGraph: s.dependencyGraph });
  });

  server.registerTool("find_bugs", { title: "Find likely bugs", description: "Run static bug detectors (SQL injection, secrets, empty catch, floating promises, sync I/O in async, any, loose equality, eval). Optionally for one file.", inputSchema: { file: z.string().optional().describe("path relative to the repo root") }, annotations: ro }, async ({ file }) => {
    try {
      const findings = assistant.findBugs(file);
      return ok(findings.map((f) => `${f.severity.toUpperCase()} ${f.file}:${f.line} [${f.rule}] ${f.message} → ${f.suggestion}`).join("\n") || "No findings.", { findings });
    } catch (e) {
      return fail(e);
    }
  });

  server.registerTool("review_diff", { title: "Review a diff", description: "Review only the lines changed in a unified diff (git diff output). Returns a Markdown review with a verdict.", inputSchema: { diff: z.string().min(10) }, annotations: ro }, async ({ diff }) => {
    try {
      const r = await assistant.review({ diff });
      return ok(r.markdown, { verdict: r.verdict, findings: r.findings });
    } catch (e) {
      return fail(e);
    }
  });

  server.registerTool("explain_file", { title: "Explain a file", description: "Explain a source file's purpose, functions and risks.", inputSchema: { file: z.string() }, annotations: ro }, async ({ file }) => {
    try {
      return ok(await assistant.explain(file));
    } catch (e) {
      return fail(e);
    }
  });

  server.registerTool("generate_tests", { title: "Generate tests", description: "Generate a Vitest test file for a source file's exported functions. Returns the content; does not write files.", inputSchema: { file: z.string() }, annotations: ro }, async ({ file }) => {
    try {
      const t = await assistant.generateTests(file);
      return ok(`// suggested path: ${t.testFile}\n${t.content}`);
    } catch (e) {
      return fail(e);
    }
  });

  server.registerTool("generate_docs", { title: "Generate API docs", description: "Generate Markdown API documentation (signatures, JSDoc, module graph).", inputSchema: {}, annotations: ro }, async () => ok(assistant.generateDocs()));

  server.registerResource("repo-summary", "repo://summary", { title: "Repository summary", mimeType: "application/json" }, async (uri) => ({
    contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(assistant.analyze().totals, null, 2) }],
  }));

  return server;
}
