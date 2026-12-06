import { guardToolOutput, redact } from "./guardrails.js";
import { windowMessages, type NoteStore } from "./memory.js";
import { denyAll, type ApprovalPolicy, type ToolRegistry } from "./tools/registry.js";
import type { AgentMessage, AgentModel, RunStatus, TraceEvent } from "./types.js";

export interface AgentOptions {
  model: AgentModel;
  tools: ToolRegistry;
  systemPrompt: string;
  maxSteps?: number;
  /** Total input+output token budget across the run. */
  maxTokens?: number;
  maxMessages?: number;
  approve?: ApprovalPolicy;
  memory?: NoteStore;
  onEvent?: (e: TraceEvent) => void;
}

export interface RunResult {
  status: RunStatus;
  answer: string;
  steps: number;
  toolCalls: number;
  usage: { inputTokens: number; outputTokens: number };
  trace: TraceEvent[];
  messages: AgentMessage[];
}

/**
 * The agent loop (ReAct with native tool use):
 *   while budget remains: model decides -> if tool calls: guard, approve, execute, observe -> repeat; else answer.
 * Everything that can go wrong is bounded: steps, tokens, tool errors, approvals, untrusted outputs.
 */
export class Agent {
  constructor(private readonly opts: AgentOptions) {}

  async run(task: string): Promise<RunResult> {
    const { model, tools, maxSteps = 8, maxTokens = 60_000, maxMessages = 40, approve = denyAll, memory, onEvent } = this.opts;
    const trace: TraceEvent[] = [];
    const emit = (e: TraceEvent) => {
      trace.push(e);
      onEvent?.(e);
    };
    const usage = { inputTokens: 0, outputTokens: 0 };
    let toolCalls = 0;

    const cleanTask = redact(task);
    if (cleanTask.redactions) emit({ type: "guardrail", kind: "input_redaction", detail: `${cleanTask.redactions} item(s) redacted` });
    const recalled = memory?.recall(cleanTask.text) ?? [];
    const system = recalled.length ? `${this.opts.systemPrompt}\n\nRelevant notes from previous runs:\n- ${recalled.join("\n- ")}` : this.opts.systemPrompt;
    const messages: AgentMessage[] = [{ role: "user", content: cleanTask.text }];

    const finish = (status: RunStatus, reason: string, answer: string, steps: number): RunResult => {
      emit({ type: "stop", status, reason });
      if (status === "completed" && memory) memory.add(cleanTask.text.slice(0, 80), answer.slice(0, 300));
      return { status, answer, steps, toolCalls, usage, trace, messages };
    };

    for (let step = 1; step <= maxSteps; step++) {
      emit({ type: "step", step });
      let turn;
      try {
        turn = await model.next(system, windowMessages(messages, maxMessages), tools.specs());
      } catch (e) {
        return finish("error", `model error: ${(e as Error).message}`, "", step);
      }
      usage.inputTokens += turn.usage.inputTokens;
      usage.outputTokens += turn.usage.outputTokens;
      emit({ type: "model", text: turn.text, toolCalls: turn.toolCalls, usage: turn.usage });
      messages.push({ role: "assistant", content: turn.text, toolCalls: turn.toolCalls });

      if (turn.stopReason === "refusal") return finish("refused", "model declined", turn.text, step);
      if (!turn.toolCalls.length) return finish("completed", "final answer", turn.text, step);
      if (usage.inputTokens + usage.outputTokens > maxTokens) return finish("budget_exceeded", `used ${usage.inputTokens + usage.outputTokens} > ${maxTokens} tokens`, turn.text, step);

      // Execute all tool calls of this turn (in parallel), answering every call so the transcript stays valid.
      const results = await Promise.all(
        turn.toolCalls.map(async (call) => {
          toolCalls++;
          if (tools.requiresApproval(call.name)) {
            const decision = await approve({ name: call.name, input: call.input });
            emit({ type: "approval", name: call.name, input: call.input, approved: decision.approved, ...(decision.reason ? { reason: decision.reason } : {}) });
            if (!decision.approved) return { call, content: `Not executed: a human rejected this action (${decision.reason ?? "no reason given"}). Continue without it.`, isError: true };
          }
          const started = performance.now();
          const result = await tools.execute(call.name, call.input);
          const ms = Math.round(performance.now() - started);
          const safe = guardToolOutput(call.name, redact(result.content).text);
          if (safe.flagged) emit({ type: "guardrail", kind: "possible_injection", detail: `in output of ${call.name}` });
          emit({ type: "tool", name: call.name, input: call.input, output: result.content, isError: result.isError, ms });
          return { call, content: safe.content, isError: result.isError };
        }),
      );
      for (const r of results) messages.push({ role: "tool", toolCallId: r.call.id, name: r.call.name, content: r.content, isError: r.isError });
    }
    return finish("max_steps", `stopped after ${maxSteps} steps`, "I could not finish within the step budget. Partial findings are in the trace.", maxSteps);
  }
}
