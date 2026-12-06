import { z } from "zod";
import type { ToolSpec } from "../types.js";

export interface ToolDefinition<S extends z.ZodType> {
  name: string;
  description: string;
  schema: S;
  /** Side-effecting tools require approval by the ApprovalPolicy before execution. */
  sideEffects?: boolean;
  timeoutMs?: number;
  execute: (input: z.infer<S>) => Promise<unknown>;
}

export interface ToolResult {
  content: string;
  isError: boolean;
}

export type ApprovalPolicy = (call: { name: string; input: unknown }) => Promise<{ approved: boolean; reason?: string }>;

export const denyAll: ApprovalPolicy = async () => ({ approved: false, reason: "no approver configured" });
export const approveAll: ApprovalPolicy = async () => ({ approved: true });

/**
 * Tool registry: single place for schemas (Zod -> JSON Schema for the model), validation, timeouts,
 * output truncation and error normalisation. Tools never throw into the agent loop — failures become
 * `isError` results the model can read and recover from.
 */
export class ToolRegistry {
  private readonly tools = new Map<string, ToolDefinition<z.ZodType>>();

  constructor(private readonly maxOutputChars = 4000) {}

  register<S extends z.ZodType>(tool: ToolDefinition<S>): this {
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(tool.name)) throw new Error(`Invalid tool name "${tool.name}"`);
    if (this.tools.has(tool.name)) throw new Error(`Tool "${tool.name}" already registered`);
    this.tools.set(tool.name, tool as unknown as ToolDefinition<z.ZodType>);
    return this;
  }

  specs(): ToolSpec[] {
    return [...this.tools.values()].map((t) => ({
      name: t.name,
      description: t.description + (t.sideEffects ? " (Has side effects; requires human approval.)" : ""),
      inputSchema: z.toJSONSchema(t.schema) as Record<string, unknown>,
    }));
  }

  requiresApproval(name: string): boolean {
    return Boolean(this.tools.get(name)?.sideEffects);
  }

  async execute(name: string, input: unknown): Promise<ToolResult> {
    const tool = this.tools.get(name);
    if (!tool) return { isError: true, content: `Unknown tool "${name}". Available: ${[...this.tools.keys()].join(", ")}` };
    const parsed = tool.schema.safeParse(input);
    if (!parsed.success) {
      return { isError: true, content: `Invalid input for ${name}: ${parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"} ${i.message}`).join("; ")}` };
    }
    const timeout = tool.timeoutMs ?? 10_000;
    try {
      const result = await Promise.race([
        tool.execute(parsed.data),
        new Promise((_, reject) => setTimeout(() => reject(new Error(`timed out after ${timeout} ms`)), timeout)),
      ]);
      let content = typeof result === "string" ? result : JSON.stringify(result);
      if (content.length > this.maxOutputChars) content = content.slice(0, this.maxOutputChars) + `\n…[truncated ${content.length - this.maxOutputChars} chars]`;
      return { isError: false, content };
    } catch (e) {
      return { isError: true, content: `${name} failed: ${(e as Error).message}` };
    }
  }
}
