import Anthropic from "@anthropic-ai/sdk";
import type { AgentMessage, AgentModel, ModelTurn, ToolSpec } from "../types.js";

/** Adapter: provider-neutral agent messages <-> Claude Messages API (tool_use / tool_result blocks). */
export class ClaudeAgentModel implements AgentModel {
  readonly name: string;
  constructor(
    private readonly client: Anthropic,
    private readonly model = "claude-opus-5-5",
    private readonly effort: "low" | "medium" | "high" | "xhigh" | "max" = "medium",
  ) {
    this.name = `claude:${model}`;
  }

  static toClaudeMessages(messages: AgentMessage[]): Anthropic.MessageParam[] {
    const out: Anthropic.MessageParam[] = [];
    for (const m of messages) {
      if (m.role === "user") out.push({ role: "user", content: m.content });
      else if (m.role === "assistant") {
        const blocks: Anthropic.ContentBlockParam[] = [];
        if (m.content) blocks.push({ type: "text", text: m.content });
        for (const c of m.toolCalls) blocks.push({ type: "tool_use", id: c.id, name: c.name, input: c.input as Record<string, unknown> });
        out.push({ role: "assistant", content: blocks.length ? blocks : "(no content)" });
      } else {
        const block: Anthropic.ToolResultBlockParam = { type: "tool_result", tool_use_id: m.toolCallId, content: m.content, is_error: m.isError };
        const prev = out.at(-1);
        // all tool results for one assistant turn must be in ONE user message
        if (prev?.role === "user" && Array.isArray(prev.content) && prev.content.every((b) => b.type === "tool_result")) prev.content.push(block);
        else out.push({ role: "user", content: [block] });
      }
    }
    return out;
  }

  async next(system: string, messages: AgentMessage[], tools: ToolSpec[]): Promise<ModelTurn> {
    const res = await this.client.messages.create({
      model: this.model,
      max_tokens: 16000,
      system,
      output_config: { effort: this.effort },
      tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema as Anthropic.Tool.InputSchema })),
      messages: ClaudeAgentModel.toClaudeMessages(messages),
    });
    const text = res.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("");
    const toolCalls = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use").map((b) => ({ id: b.id, name: b.name, input: b.input }));
    const known = ["end_turn", "tool_use", "max_tokens", "refusal"] as const;
    return {
      text,
      toolCalls,
      stopReason: (known as readonly string[]).includes(res.stop_reason ?? "") ? (res.stop_reason as ModelTurn["stopReason"]) : "other",
      usage: { inputTokens: res.usage.input_tokens, outputTokens: res.usage.output_tokens },
    };
  }
}
