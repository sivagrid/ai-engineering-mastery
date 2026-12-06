import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

export interface FunctionInfo {
  name: string;
  file: string;
  line: number;
  exported: boolean;
  async: boolean;
  params: { name: string; type: string }[];
  returnType: string;
  complexity: number; // cyclomatic: 1 + decision points
  doc?: string;
  className?: string;
}

export interface FileInfo {
  file: string; // relative to repo root, forward slashes
  loc: number;
  imports: string[];
  exports: string[];
  functions: FunctionInfo[];
  classes: string[];
  todos: { line: number; text: string }[];
}

export interface RepoSummary {
  root: string;
  files: FileInfo[];
  totals: { files: number; loc: number; functions: number; exported: number; avgComplexity: number; maxComplexity: { name: string; file: string; value: number } | null };
  dependencyGraph: { from: string; to: string }[];
}

const SOURCE = /\.(ts|tsx|js|mjs|cjs)$/;
const IGNORE = new Set(["node_modules", "dist", "build", "coverage", ".git"]);

export function listSourceFiles(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (IGNORE.has(entry.name) || entry.name.startsWith(".")) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (SOURCE.test(entry.name) && !entry.name.endsWith(".d.ts")) out.push(full);
    }
  };
  walk(root);
  return out.sort();
}

export function parse(file: string, text = fs.readFileSync(file, "utf8")): ts.SourceFile {
  return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
}

export const lineOf = (sf: ts.SourceFile, node: ts.Node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;

/** Cyclomatic complexity: 1 + number of branching constructs. */
export function complexity(node: ts.Node): number {
  let c = 1;
  const visit = (n: ts.Node) => {
    switch (n.kind) {
      case ts.SyntaxKind.IfStatement:
      case ts.SyntaxKind.ConditionalExpression:
      case ts.SyntaxKind.ForStatement:
      case ts.SyntaxKind.ForInStatement:
      case ts.SyntaxKind.ForOfStatement:
      case ts.SyntaxKind.WhileStatement:
      case ts.SyntaxKind.DoStatement:
      case ts.SyntaxKind.CaseClause:
      case ts.SyntaxKind.CatchClause:
        c++;
        break;
      case ts.SyntaxKind.BinaryExpression: {
        const op = (n as ts.BinaryExpression).operatorToken.kind;
        if (op === ts.SyntaxKind.AmpersandAmpersandToken || op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken) c++;
      }
    }
    // don't descend into nested functions: they are measured separately
    if (n !== node && (ts.isFunctionLike(n) || ts.isClassLike(n))) return;
    ts.forEachChild(n, visit);
  };
  visit(node);
  return c;
}

const hasExport = (n: ts.Node) => ts.canHaveModifiers(n) && (ts.getModifiers(n) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
const isAsync = (n: ts.Node) => ts.canHaveModifiers(n) && (ts.getModifiers(n) ?? []).some((m) => m.kind === ts.SyntaxKind.AsyncKeyword);

function jsDoc(n: ts.Node): string | undefined {
  const docs = (n as unknown as { jsDoc?: ts.JSDoc[] }).jsDoc;
  const text = docs?.map((d) => (typeof d.comment === "string" ? d.comment : "")).join(" ").trim();
  return text || undefined;
}

function fnInfo(sf: ts.SourceFile, rel: string, node: ts.FunctionLikeDeclaration, name: string, exported: boolean, className?: string): FunctionInfo {
  return {
    name,
    file: rel,
    line: lineOf(sf, node),
    exported,
    async: isAsync(node),
    params: node.parameters.map((p) => ({ name: p.name.getText(sf), type: p.type?.getText(sf) ?? "unknown" })),
    returnType: node.type?.getText(sf) ?? (isAsync(node) ? "Promise<unknown>" : "unknown"),
    complexity: complexity(node),
    ...(jsDoc(node) ? { doc: jsDoc(node)! } : {}),
    ...(className ? { className } : {}),
  };
}

export function analyzeFile(root: string, file: string): FileInfo {
  const text = fs.readFileSync(file, "utf8");
  const sf = parse(file, text);
  const rel = path.relative(root, file).replace(/\\/g, "/");
  const info: FileInfo = { file: rel, loc: text.split(/\r?\n/).filter((l) => l.trim()).length, imports: [], exports: [], functions: [], classes: [], todos: [] };
  text.split(/\r?\n/).forEach((l, i) => {
    const m = l.match(/\/\/\s*(TODO|FIXME|HACK)\b:?\s*(.*)/);
    if (m) info.todos.push({ line: i + 1, text: `${m[1]}: ${m[2]}`.trim() });
  });
  for (const stmt of sf.statements) {
    if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier)) info.imports.push(stmt.moduleSpecifier.text);
    if (ts.isFunctionDeclaration(stmt) && stmt.name) {
      info.functions.push(fnInfo(sf, rel, stmt, stmt.name.text, hasExport(stmt)));
      if (hasExport(stmt)) info.exports.push(stmt.name.text);
    }
    if (ts.isClassDeclaration(stmt) && stmt.name) {
      info.classes.push(stmt.name.text);
      if (hasExport(stmt)) info.exports.push(stmt.name.text);
      for (const member of stmt.members) {
        if (ts.isMethodDeclaration(member) && member.name && ts.isIdentifier(member.name)) {
          const priv = (ts.getModifiers(member) ?? []).some((m) => m.kind === ts.SyntaxKind.PrivateKeyword);
          info.functions.push(fnInfo(sf, rel, member, member.name.text, hasExport(stmt) && !priv, stmt.name.text));
        }
      }
    }
    if (ts.isVariableStatement(stmt) && hasExport(stmt)) {
      for (const d of stmt.declarationList.declarations) {
        if (!ts.isIdentifier(d.name)) continue;
        info.exports.push(d.name.text);
        if (d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))) info.functions.push(fnInfo(sf, rel, d.initializer, d.name.text, true));
      }
    }
  }
  return info;
}

export function analyzeRepo(root: string): RepoSummary {
  const files = listSourceFiles(root).map((f) => analyzeFile(root, f));
  const fns = files.flatMap((f) => f.functions);
  const max = fns.reduce<FunctionInfo | null>((a, b) => (!a || b.complexity > a.complexity ? b : a), null);
  const graph = files.flatMap((f) =>
    f.imports.filter((i) => i.startsWith(".")).map((i) => ({ from: f.file, to: path.posix.normalize(path.posix.join(path.posix.dirname(f.file), i)).replace(/\.js$/, ".ts") })),
  );
  return {
    root,
    files,
    totals: {
      files: files.length,
      loc: files.reduce((s, f) => s + f.loc, 0),
      functions: fns.length,
      exported: fns.filter((f) => f.exported).length,
      avgComplexity: fns.length ? Number((fns.reduce((s, f) => s + f.complexity, 0) / fns.length).toFixed(2)) : 0,
      maxComplexity: max ? { name: max.className ? `${max.className}.${max.name}` : max.name, file: max.file, value: max.complexity } : null,
    },
    dependencyGraph: graph,
  };
}

/** Resolve a user-supplied path inside the allowed root (prevents path traversal). */
export function safeResolve(root: string, rel: string): string {
  const full = path.resolve(root, rel);
  const r = path.resolve(root);
  if (full !== r && !full.startsWith(r + path.sep)) throw new Error(`Path "${rel}" escapes the repository root`);
  if (!fs.existsSync(full)) throw new Error(`Not found: ${rel}`);
  return full;
}
