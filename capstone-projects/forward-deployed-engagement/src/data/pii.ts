/**
 * Pattern-based PII redaction for the identifiers in the customer's policy: emails, phone numbers, account numbers.
 * Names need entity recognition and are NOT covered (documented limitation, Book 13 exercise 4).
 * Patterns are configuration the customer's security team should review.
 */
export interface PiiPattern {
  kind: string;
  regex: RegExp;
}

export const DEFAULT_PII_PATTERNS: PiiPattern[] = [
  { kind: "EMAIL", regex: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g },
  { kind: "ACCOUNT", regex: /\bACCT-\d{6}\b/g },
  // International (+44 20 7946 0958, +65 6123 4567) and local trunk-prefixed (090-1234-5678) formats.
  // Deliberately does not match ISO dates (2026-03-04) or plain amounts.
  { kind: "PHONE", regex: /\+\d{1,3}[ -]?\d{1,4}(?:[ -]?\d{2,4}){1,4}\b|\b0\d{1,3}-\d{3,4}-\d{4}\b/g },
];

export interface Redaction {
  text: string;
  counts: Record<string, number>;
}

export function redact(text: string, patterns: PiiPattern[] = DEFAULT_PII_PATTERNS): Redaction {
  const counts: Record<string, number> = {};
  let out = text;
  for (const { kind, regex } of patterns) {
    out = out.replace(new RegExp(regex.source, regex.flags), () => {
      counts[kind] = (counts[kind] ?? 0) + 1;
      return `[${kind}]`;
    });
  }
  return { text: out, counts };
}

export function findPii(text: string, patterns: PiiPattern[] = DEFAULT_PII_PATTERNS): { kind: string; match: string }[] {
  return patterns.flatMap(({ kind, regex }) => [...text.matchAll(new RegExp(regex.source, regex.flags))].map((m) => ({ kind, match: m[0] })));
}

export class EgressBlockedError extends Error {
  constructor(readonly findings: { kind: string }[]) {
    super(`Egress blocked: outbound text contains ${findings.map((f) => f.kind).join(", ")}`);
    this.name = "EgressBlockedError";
  }
}

/** The invariant from the brief, enforced at the network boundary: refuse to send if anything slipped through. */
export function assertNoPii(text: string, patterns: PiiPattern[] = DEFAULT_PII_PATTERNS): void {
  const findings = findPii(text, patterns);
  if (findings.length) throw new EgressBlockedError(findings);
}
