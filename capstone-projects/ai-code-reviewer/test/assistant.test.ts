import fs from "node:fs";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { findBugs } from "../src/analysis/bugs.js";
import { analyzeRepo, complexity, parse, safeResolve } from "../src/analysis/repo.js";
import { CodeAssistant } from "../src/assistant.js";
import { TemplateCodeModel } from "../src/llm/code-model.js";
import { createCodeAssistantServer } from "../src/mcp/server.js";
import { parseUnifiedDiff } from "../src/review/diff.js";

const root = path.resolve(import.meta.dirname, "../sample-repo");
const assistant = new CodeAssistant(root, new TemplateCodeModel());

describe("repository analysis (TypeScript compiler API)", () => {
  it("summarises files, functions, exports and the module graph", () => {
    const s = analyzeRepo(root);
    expect(s.totals).toMatchObject({ files: 3, functions: 8 });
    expect(s.totals.maxComplexity).toMatchObject({ name: "shippingTier", value: 6 });
    expect(s.dependencyGraph).toEqual([{ from: "src/orders.ts", to: "src/db.ts" }]);
    const users = s.files.find((f) => f.file === "src/users.ts")!;
    expect(users.functions.find((f) => f.name === "normaliseEmail")!.doc).toMatch(/Normalises/);
    expect(users.classes).toEqual(["UserService"]);
  });
  it("computes cyclomatic complexity", () => {
    const sf = parse("x.ts", "function f(a: number) { if (a > 1 && a < 5) return 1; for (;;) {} return a ? 2 : 3; }");
    expect(complexity(sf.statements[0]!)).toBe(5);
  });
  it("blocks path traversal", () => {
    expect(() => safeResolve(root, "../package.json")).toThrow(/escapes/);
  });
});

describe("bug detection", () => {
  const findings = findBugs(path.join(root, "src/orders.ts"), "src/orders.ts");
  const rules = findings.map((f) => f.rule);
  it("finds every planted bug in orders.ts", () => {
    expect(rules).toEqual(expect.arrayContaining(["hardcoded-secret", "sql-injection", "sync-io-in-async", "empty-catch", "floating-promise", "loose-equality", "explicit-any", "console-log"]));
    expect(findings[0]!.severity).toBe("blocker");
  });
  it("accepts `== null` and parameterised SQL", () => {
    const f = findBugs("x.ts", "x.ts", "export async function q(db: any, id: string) { if (id == null) return; return db.query('SELECT * FROM t WHERE id = $1', [id]); }");
    expect(f.map((x) => x.rule)).toEqual(["explicit-any"]);
  });
});

describe("review", () => {
  it("parses unified diffs into changed new-file lines", () => {
    const changes = parseUnifiedDiff(fs.readFileSync(path.join(root, "changes.diff"), "utf8"));
    expect(changes[0]!.file).toBe("src/orders.ts");
    expect([...changes[0]!.addedLines]).toEqual([15, 28]);
  });
  it("diff review reports only findings on changed lines and requests changes for blockers", async () => {
    const r = await assistant.review({ diff: fs.readFileSync(path.join(root, "changes.diff"), "utf8") });
    expect(r.findings.map((f) => f.line)).toEqual([15, 28]);
    expect(r.verdict).toBe("Request changes");
    expect(r.markdown).toMatch(/sql-injection/);
  });
  it("clean file gets approved with nits at most", async () => {
    const r = await assistant.review({ files: ["src/db.ts"] });
    expect(r.verdict).toBe("Approve");
  });
});

describe("generation", () => {
  it("generates a Vitest scaffold with an executable smoke test for pure functions", async () => {
    const t = await assistant.generateTests("src/orders.ts");
    expect(t.testFile).toBe("test/orders.test.ts");
    expect(t.content).toMatch(/import \{ orderTotal, .*shippingTier \} from "..\/src\/orders.js"/);
    expect(t.content).toMatch(/orderTotal\(\[\{ price: 1000, qty: 2 \}\], 10\)/);
    expect(t.content).toMatch(/covers all 6 branches/);
    expect(t.content).not.toMatch(/items = 0/);
  });
  it("uses realistic sample inputs derived from parameter names and types", async () => {
    const { content } = await assistant.generateTests("src/users.ts");
    expect(content).toMatch(/normaliseEmail\(" Jane\.Doe@Example\.com "\)/);
  });
  it("generates API docs with signatures, JSDoc and the module graph", () => {
    const md = assistant.generateDocs();
    expect(md).toMatch(/### `normaliseEmail\(email: string\): string`/);
    expect(md).toMatch(/flowchart LR/);
  });
  it("explains a file from AST facts", async () => {
    expect(await assistant.explain("src/orders.ts")).toMatch(/TODO: retry on failure/);
  });
});

describe("MCP server", () => {
  it("exposes read-only tools that work end-to-end", async () => {
    const [ct, st] = InMemoryTransport.createLinkedPair();
    await createCodeAssistantServer(assistant).connect(st);
    const client = new Client({ name: "t", version: "1" });
    await client.connect(ct);
    const tools = (await client.listTools()).tools;
    expect(tools.map((t) => t.name).sort()).toEqual(["analyze_repo", "explain_file", "find_bugs", "generate_docs", "generate_tests", "review_diff"]);
    expect(tools.every((t) => t.annotations?.readOnlyHint !== false)).toBe(true);
    const bugs = await client.callTool({ name: "find_bugs", arguments: { file: "src/orders.ts" } });
    expect((bugs.content as { text: string }[])[0]!.text).toMatch(/BLOCKER src\/orders.ts:4 \[hardcoded-secret\]/);
    const bad = await client.callTool({ name: "explain_file", arguments: { file: "../../etc/passwd" } });
    expect(bad.isError).toBe(true);
    await client.close();
  });
});
