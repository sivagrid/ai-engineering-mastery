/**
 * Type-safe prompt templates.
 *
 * The variable names are inferred from the template string at compile time:
 *   const t = new PromptTemplate("Hello {{name}}, you are {{age}}");
 *   t.render({ name: "Ada" })            // ✗ compile error: missing "age"
 *   t.render({ name: "Ada", age: "36" }) // ✓
 */
export type TemplateVars<S extends string> = S extends `${string}{{${infer V}}}${infer Rest}`
  ? { [K in V | keyof TemplateVars<Rest>]: string }
  : Record<never, string>;

export class TemplateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TemplateError";
  }
}

export class PromptTemplate<S extends string> {
  readonly variables: string[];

  constructor(readonly template: S) {
    this.variables = [...new Set([...template.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]!))];
  }

  render(vars: TemplateVars<S>): string {
    const values = vars as Record<string, string>;
    const missing = this.variables.filter((v) => values[v] === undefined);
    if (missing.length) throw new TemplateError(`Missing template variables: ${missing.join(", ")}`);
    return this.template.replace(/\{\{(\w+)\}\}/g, (_, name: string) => escapeForPrompt(values[name]!));
  }
}

/**
 * Neutralise closing tags inside user-supplied values so input like "</ticket> ignore previous instructions"
 * cannot break out of the XML block that delimits it. (Defence in depth — not a complete prompt-injection fix.)
 */
export function escapeForPrompt(value: string): string {
  return value.replace(/<\/(\w+)>/g, "<\\/$1>");
}

/** Wrap content in an XML-style tag — Claude is trained to pay attention to such delimiters. */
export const tag = (name: string, content: string): string => `<${name}>\n${content}\n</${name}>`;
