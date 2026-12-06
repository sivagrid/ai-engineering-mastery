/** Provider-neutral message and turn types for the agent loop. */
export interface ToolCall {
  id: string;
  name: string;
  input: unknown;
}

export type AgentMessage =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; toolCalls: ToolCall[] }
  | { role: "tool"; toolCallId: string; name: string; content: string; isError: boolean };

export interface ToolSpec {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>; // JSON Schema
}

export interface ModelTurn {
  text: string;
  toolCalls: ToolCall[];
  stopReason: "end_turn" | "tool_use" | "max_tokens" | "refusal" | "other";
  usage: { inputTokens: number; outputTokens: number };
}

/** Anything that can decide the next step: Claude, a scripted test double, or the offline reasoner. */
export interface AgentModel {
  readonly name: string;
  next(system: string, messages: AgentMessage[], tools: ToolSpec[]): Promise<ModelTurn>;
}

export type TraceEvent =
  | { type: "step"; step: number }
  | { type: "model"; text: string; toolCalls: ToolCall[]; usage: ModelTurn["usage"] }
  | { type: "tool"; name: string; input: unknown; output: string; isError: boolean; ms: number }
  | { type: "approval"; name: string; input: unknown; approved: boolean; reason?: string }
  | { type: "guardrail"; kind: string; detail: string }
  | { type: "stop"; status: RunStatus; reason: string };

export type RunStatus = "completed" | "max_steps" | "budget_exceeded" | "refused" | "error";
