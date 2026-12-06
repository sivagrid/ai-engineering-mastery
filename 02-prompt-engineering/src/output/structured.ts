import type { z } from "zod";
import type { CompletionRequest, LlmProvider, Usage } from "../llm/types.js";

export class OutputParseError extends Error {
  constructor(
    message: string,
    readonly raw: string,
  ) {
    super(message);
    this.name = "OutputParseError";
  }
}

/**
 * Extract the first JSON object/array from model text.
 * Handles ```json fences, leading prose ("Here is the JSON:") and trailing commentary.
 */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
  const candidate = fenced ?? sliceBalanced(text);
  if (candidate === undefined) throw new OutputParseError("No JSON object found in model output", text);
  try {
    return JSON.parse(candidate);
  } catch (e) {
    throw new OutputParseError(`Invalid JSON: ${(e as Error).message}`, text);
  }
}

/** Return the first balanced {...} or [...] substring, respecting strings and escapes. */
function sliceBalanced(text: string): string | undefined {
  const start = text.search(/[[{]/);
  if (start < 0) return undefined;
  const open = text[start]!;
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i]!;
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === open) depth++;
    else if (c === close && --depth === 0) return text.slice(start, i + 1);
  }
  return undefined;
}

export function parseWithSchema<T>(text: string, schema: z.ZodType<T>): T {
  const data = extractJson(text);
  const result = schema.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ");
    throw new OutputParseError(`Schema validation failed: ${issues}`, text);
  }
  return result.data;
}

export interface StructuredResult<T> {
  data: T;
  attempts: number;
  usage: Usage;
}

/**
 * Ask for JSON, validate it with Zod, and on failure send the validation error back to the model
 * ("repair loop"). With the real Claude API prefer native structured outputs (output_config.format,
 * see project 03) — this loop is the portable fallback that works with any provider.
 */
export async function completeStructured<T>(
  provider: LlmProvider,
  request: CompletionRequest,
  schema: z.ZodType<T>,
  maxAttempts = 3,
): Promise<StructuredResult<T>> {
  const messages = [...request.messages];
  const usage: Usage = { inputTokens: 0, outputTokens: 0 };
  let lastError: OutputParseError | undefined;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const response = await provider.complete({ ...request, messages });
    usage.inputTokens += response.usage.inputTokens;
    usage.outputTokens += response.usage.outputTokens;
    try {
      return { data: parseWithSchema(response.text, schema), attempts: attempt, usage };
    } catch (e) {
      if (!(e instanceof OutputParseError)) throw e;
      lastError = e;
      messages.push(
        { role: "assistant", content: response.text },
        { role: "user", content: `Your previous output was invalid: ${e.message}\nReturn ONLY the corrected JSON object.` },
      );
    }
  }
  throw lastError ?? new OutputParseError("Structured completion failed", "");
}
