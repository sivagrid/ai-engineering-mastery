import type { AgentMessage, AgentModel, ModelTurn, ToolCall, ToolSpec } from "../types.js";

/** Test double: returns pre-scripted turns, or computes them from the conversation. */
export class ScriptedModel implements AgentModel {
  readonly name = "scripted";
  readonly calls: { system: string; messages: AgentMessage[]; tools: ToolSpec[] }[] = [];
  private i = 0;
  constructor(private readonly script: (Partial<ModelTurn> & { toolCalls?: ToolCall[] })[] | ((messages: AgentMessage[]) => Partial<ModelTurn>)) {}

  async next(system: string, messages: AgentMessage[], tools: ToolSpec[]): Promise<ModelTurn> {
    this.calls.push({ system, messages: structuredClone(messages), tools });
    const t = typeof this.script === "function" ? this.script(messages) : (this.script[this.i++] ?? { text: "done" });
    const toolCalls = t.toolCalls ?? [];
    return { text: t.text ?? "", toolCalls, stopReason: t.stopReason ?? (toolCalls.length ? "tool_use" : "end_turn"), usage: t.usage ?? { inputTokens: 100, outputTokens: 20 } };
  }
}
