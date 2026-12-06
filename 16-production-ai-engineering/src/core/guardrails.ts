const PII: [RegExp, string][] = [
  [/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, "[EMAIL]"],
  [/\b\d(?:[ -]?\d){12,15}\b/g, "[CARD]"],
  [/\b(?:\+?\d{1,3}[ -]?)?(?:\(\d{3}\)|\d{3})[ -]?\d{3}[ -]?\d{4}\b/g, "[PHONE]"],
  [/\b(?:sk-ant-|sk-|ghp_|AKIA)[A-Za-z0-9_-]{10,}\b/g, "[SECRET]"],
];

export function redactPii(text: string): { text: string; count: number } {
  let count = 0;
  let out = text;
  for (const [re, label] of PII) out = out.replace(re, () => (count++, label));
  return { text: out, count };
}

const INJECTION = [
  /ignore (all |any )?(previous|prior|above) (instructions|rules)/i,
  /disregard (the |your )?(system prompt|instructions)/i,
  /reveal (the |your )?(system prompt|hidden instructions)/i,
  /you are now (dan|in developer mode)/i,
];

/** Heuristic detector — a signal for logging/blocking policy, not a complete defence. */
export function detectInjection(text: string): boolean {
  return INJECTION.some((re) => re.test(text));
}

export function validateJsonKeys(text: string, keys: string[]): string | undefined {
  const json = text.match(/\{[\s\S]*\}/)?.[0];
  if (!json) return "output is not JSON";
  try {
    const obj = JSON.parse(json) as Record<string, unknown>;
    const missing = keys.filter((k) => !(k in obj));
    return missing.length ? `missing keys: ${missing.join(", ")}` : undefined;
  } catch {
    return "output is not valid JSON";
  }
}
