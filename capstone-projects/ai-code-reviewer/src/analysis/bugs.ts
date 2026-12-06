import ts from "typescript";
import { lineOf, parse } from "./repo.js";

export type Severity = "blocker" | "major" | "minor";

export interface Finding {
  rule: string;
  severity: Severity;
  file: string;
  line: number;
  message: string;
  suggestion: string;
  source: "static" | "llm";
}

/**
 * AST-based bug detectors. Deterministic, fast, explainable — the first line of an AI review.
 * Each rule documents *why* it matters, so findings are actionable.
 */
interface Rule {
  id: string;
  severity: Severity;
  check: (node: ts.Node, sf: ts.SourceFile, ctx: { asyncFns: Set<string> }) => { message: string; suggestion: string } | undefined;
}

const SECRET = /^(sk-(live|test|ant)?-?[A-Za-z0-9]{8,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,})$/;
const SQL = /\b(select|insert|update|delete)\b[\s\S]*\b(from|into|set|where)\b/i;

function isInsideAsync(node: ts.Node): boolean {
  for (let p = node.parent; p; p = p.parent) {
    if (ts.isFunctionLike(p)) return (ts.canHaveModifiers(p) ? ts.getModifiers(p) ?? [] : []).some((m) => m.kind === ts.SyntaxKind.AsyncKeyword);
  }
  return false;
}

function stringParts(node: ts.Node): string {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isBinaryExpression(node)) return stringParts(node.left) + " " + stringParts(node.right);
  if (ts.isTemplateExpression(node)) return node.head.text + node.templateSpans.map((s) => s.literal.text).join(" ");
  return "";
}

export const RULES: Rule[] = [
  {
    id: "sql-injection",
    severity: "blocker",
    check: (n) => {
      const concat = (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken) || (ts.isTemplateExpression(n) && n.templateSpans.length > 0);
      if (!concat || (n.parent && ts.isBinaryExpression(n.parent) && n.parent.operatorToken.kind === ts.SyntaxKind.PlusToken)) return;
      return SQL.test(stringParts(n)) ? { message: "SQL built by string concatenation/interpolation — SQL injection risk", suggestion: "Use parameterised queries: db.query('... WHERE customer = $1', [customer])" } : undefined;
    },
  },
  {
    id: "hardcoded-secret",
    severity: "blocker",
    check: (n) => (ts.isStringLiteral(n) && SECRET.test(n.text) ? { message: "Hard-coded credential in source code", suggestion: "Load it from the environment or a secret manager and rotate the exposed key" } : undefined),
  },
  {
    id: "empty-catch",
    severity: "major",
    check: (n) => (ts.isCatchClause(n) && n.block.statements.length === 0 ? { message: "Empty catch block swallows errors silently", suggestion: "Log with context and rethrow, or return a typed error result" } : undefined),
  },
  {
    id: "floating-promise",
    severity: "major",
    check: (n, sf, ctx) => {
      if (!ts.isExpressionStatement(n) || !ts.isCallExpression(n.expression)) return;
      const callee = n.expression.expression.getText(sf);
      const known = ["fetch", ...ctx.asyncFns];
      return known.includes(callee) ? { message: `Promise from ${callee}() is not awaited or handled — failures are lost`, suggestion: `await ${callee}(...) (inside try/catch) or attach .catch()` } : undefined;
    },
  },
  {
    id: "sync-io-in-async",
    severity: "major",
    check: (n, sf) => {
      if (!ts.isCallExpression(n)) return;
      const name = n.expression.getText(sf);
      return /\b(readFileSync|writeFileSync|existsSync|execSync)$/.test(name) && isInsideAsync(n)
        ? { message: `${name} blocks the event loop inside an async function`, suggestion: "Use the fs/promises (or async child_process) equivalent" }
        : undefined;
    },
  },
  {
    id: "loose-equality",
    severity: "minor",
    check: (n, sf) => {
      if (!ts.isBinaryExpression(n)) return;
      const op = n.operatorToken.kind;
      if (op !== ts.SyntaxKind.EqualsEqualsToken && op !== ts.SyntaxKind.ExclamationEqualsToken) return;
      if (n.right.kind === ts.SyntaxKind.NullKeyword || n.left.kind === ts.SyntaxKind.NullKeyword) return; // `x == null` is an accepted idiom
      return { message: `Loose equality (${n.operatorToken.getText(sf)}) performs type coercion`, suggestion: "Use === / !==" };
    },
  },
  {
    id: "explicit-any",
    severity: "minor",
    check: (n) => (n.kind === ts.SyntaxKind.AnyKeyword ? { message: "Explicit `any` disables type checking", suggestion: "Use a precise type or `unknown` + narrowing (e.g. Zod parse)" } : undefined),
  },
  {
    id: "console-log",
    severity: "minor",
    check: (n, sf) =>
      ts.isCallExpression(n) && n.expression.getText(sf) === "console.log" ? { message: "console.log in production code (may leak PII, unstructured)", suggestion: "Use the structured logger with redaction" } : undefined,
  },
  {
    id: "eval-usage",
    severity: "blocker",
    check: (n, sf) => (ts.isCallExpression(n) && ["eval", "Function"].includes(n.expression.getText(sf)) ? { message: "Dynamic code evaluation", suggestion: "Parse data with JSON.parse + schema validation" } : undefined),
  },
];

export function findBugs(file: string, relPath: string, text?: string): Finding[] {
  const sf = parse(file, text);
  const asyncFns = new Set<string>();
  sf.forEachChild(function collect(n) {
    if (ts.isFunctionDeclaration(n) && n.name && (ts.getModifiers(n) ?? []).some((m) => m.kind === ts.SyntaxKind.AsyncKeyword)) asyncFns.add(n.name.text);
    ts.forEachChild(n, collect);
  });
  const findings: Finding[] = [];
  const visit = (n: ts.Node) => {
    for (const rule of RULES) {
      const hit = rule.check(n, sf, { asyncFns });
      if (hit) findings.push({ rule: rule.id, severity: rule.severity, file: relPath, line: lineOf(sf, n), ...hit, source: "static" });
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  const order = { blocker: 0, major: 1, minor: 2 };
  return findings.sort((a, b) => order[a.severity] - order[b.severity] || a.line - b.line);
}
