import path from "node:path";
import type { FileInfo, FunctionInfo, RepoSummary } from "../analysis/repo.js";

/** Example values per parameter type, used for generated test inputs. */
export function sampleValue(type: string, name: string): string {
  const t = type.replace(/\s/g, "");
  if (/^number$/.test(t)) return /percent/i.test(name) ? "10" : "42";
  if (/^string$/.test(t)) return /email/i.test(name) ? '" Jane.Doe@Example.com "' : `"${name}-sample"`;
  if (/^boolean$/.test(t)) return "true";
  if (/\[\]$|^Array</.test(t)) {
    const inner = t.replace(/\[\]$/, "");
    if (/price.*qty|qty.*price/.test(inner)) return "[{ price: 1000, qty: 2 }]";
    return "[]";
  }
  return "undefined as never";
}

function isPureCandidate(fn: FunctionInfo): boolean {
  return !fn.async && !fn.className && fn.params.every((p) => /^(number|string|boolean)$|\[\]$/.test(p.type.replace(/\s/g, "")));
}

/**
 * Deterministic Vitest test scaffold for a file's exported functions.
 * Pure-looking functions get an executable smoke test + edge-case todos; everything else gets todos.
 * In live mode, Claude fills in real assertions (see CodeModel.writeTests).
 */
export function generateTestScaffold(file: FileInfo, importFromTestDir = true): string {
  const exported = file.functions.filter((f) => f.exported && !f.className);
  const importPath = importFromTestDir ? `../${file.file.replace(/\.ts$/, ".js")}` : `./${path.posix.basename(file.file).replace(/\.ts$/, ".js")}`;
  const lines = [`import { describe, expect, it } from "vitest";`, `import { ${exported.map((f) => f.name).join(", ")} } from "${importPath}";`, ""];
  for (const fn of exported) {
    lines.push(`describe("${fn.name}", () => {`);
    const args = fn.params.map((p) => sampleValue(p.type, p.name)).join(", ");
    if (isPureCandidate(fn)) {
      lines.push(`  it("returns a ${fn.returnType} for typical input", () => {`);
      lines.push(`    const result = ${fn.name}(${args});`);
      lines.push(`    expect(typeof result).toBe("${fn.returnType === "number" ? "number" : fn.returnType === "boolean" ? "boolean" : "string"}");`);
      lines.push("  });");
    }
    for (const p of fn.params) {
      const t = p.type.replace(/\s/g, "");
      if (/\[\]$|^Array</.test(t)) lines.push(`  it.todo("handles an empty ${p.name} array");`);
      else if (t === "number") lines.push(`  it.todo("handles ${p.name} = 0 and negative ${p.name}");`);
      else if (t === "string") lines.push(`  it.todo("handles empty and whitespace-only ${p.name}");`);
    }
    if (fn.async) lines.push(`  it.todo("rejects with a typed error when the dependency fails");`);
    if (fn.complexity > 3) lines.push(`  it.todo("covers all ${fn.complexity} branches (cyclomatic complexity ${fn.complexity})");`);
    lines.push("});", "");
  }
  return lines.join("\n");
}

/** Markdown API documentation generated from the AST (signatures + JSDoc) and the module graph. */
export function generateDocs(summary: RepoSummary): string {
  const out = ["# API Reference", "", `Generated from source (${summary.totals.files} files, ${summary.totals.functions} functions).`, ""];
  if (summary.dependencyGraph.length) {
    out.push("## Module dependencies", "", "```mermaid", "flowchart LR");
    for (const e of summary.dependencyGraph) out.push(`  ${JSON.stringify(e.from)} --> ${JSON.stringify(e.to)}`.replace(/"/g, ""));
    out.push("```", "");
  }
  for (const f of summary.files) {
    const exported = f.functions.filter((fn) => fn.exported);
    if (!exported.length && !f.classes.length) continue;
    out.push(`## \`${f.file}\``, "");
    for (const c of f.classes) out.push(`- **class \`${c}\`**`);
    if (f.classes.length) out.push("");
    for (const fn of exported) {
      const sig = `${fn.async ? "async " : ""}${fn.className ? `${fn.className}.` : ""}${fn.name}(${fn.params.map((p) => `${p.name}: ${p.type}`).join(", ")}): ${fn.returnType}`;
      out.push(`### \`${sig}\``, "", fn.doc ?? "_No documentation comment._", "", `Line ${fn.line} · complexity ${fn.complexity}`, "");
    }
  }
  return out.join("\n");
}
