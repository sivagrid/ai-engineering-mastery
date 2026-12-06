import type { AgentMessage, AgentModel, ModelTurn, ToolSpec } from "../types.js";

/**
 * Deterministic offline "reasoner" for the incident demo. It is NOT an LLM: it follows a fixed investigation
 * policy and reads real tool outputs to decide the next step, so the agent loop, tools, approvals and guardrails
 * all run for real without an API key. With LLM_PROVIDER=anthropic, Claude makes these decisions instead.
 */
export class IncidentReasoner implements AgentModel {
  readonly name = "offline-incident-reasoner";
  private n = 0;

  async next(_system: string, messages: AgentMessage[], _tools: ToolSpec[]): Promise<ModelTurn> {
    const service = (messages[0]?.role === "user" ? messages[0].content : "").match(/\b(checkout|payments|search|auth)\b/i)?.[1]?.toLowerCase() ?? "checkout";
    const toolOut = (name: string) => [...messages].reverse().find((m): m is Extract<AgentMessage, { role: "tool" }> => m.role === "tool" && m.name === name);
    const call = (name: string, input: unknown, text: string): ModelTurn => ({ text, toolCalls: [{ id: `call_${++this.n}`, name, input }], stopReason: "tool_use", usage: { inputTokens: 400, outputTokens: 60 } });
    const done = (text: string): ModelTurn => ({ text, toolCalls: [], stopReason: "end_turn", usage: { inputTokens: 500, outputTokens: 120 } });

    const metrics = toolOut("get_metrics");
    if (!metrics) return call("get_metrics", { service }, `First I'll check ${service} metrics.`);
    const errorRate = Number(metrics.content.match(/"errorRatePct":\s*([\d.]+)/)?.[1] ?? 0);
    if (errorRate < 1) return done(`${service} looks healthy (error rate ${errorRate}%). No action needed.`);

    const deploys = toolOut("get_recent_deploys");
    if (!deploys) return call("get_recent_deploys", { service, hours: 6 }, `Error rate is ${errorRate}%. Checking recent deploys.`);
    const version = deploys.content.match(/"version":\s*"([^"]+)"/)?.[1];

    const runbook = toolOut("search_runbook");
    if (!runbook) return call("search_runbook", { query: "rollback failed deployment" }, `Deploy ${version} preceded the spike. Looking up the rollback runbook.`);

    const note = toolOut("post_incident_note");
    if (!note) return call("post_incident_note", { service, text: `Error rate ${errorRate}% after deploy ${version}. Recommend rollback per runbook.` }, "Posting an incident note for the on-call channel.");
    const posted = !note.isError;
    return done(
      `Root cause (likely): deploy ${version} of ${service} raised the error rate to ${errorRate}%. ` +
        `Recommended action: roll back to the previous build using the pipeline's rollback job (about four minutes). ` +
        (posted ? "An incident note was posted." : "The incident note was NOT posted (approval was declined)."),
    );
  }
}
