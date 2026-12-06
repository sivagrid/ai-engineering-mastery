import { Annotation, Command, END, interrupt, START, StateGraph, type BaseCheckpointSaver } from "@langchain/langgraph";

/**
 * Production-change workflow:
 *   classify risk -> (low) execute -> notify
 *                 -> (high) draft plan -> HUMAN APPROVAL (interrupt) -> execute | reject -> notify
 *
 * Node names must not collide with state keys (hence draft_plan / human_approval).
 * State is defined with Annotation; `log` uses a reducer so every node APPENDS instead of overwriting.
 */
export const ChangeState = Annotation.Root({
  request: Annotation<string>(),
  service: Annotation<string>(),
  risk: Annotation<"low" | "high">(),
  plan: Annotation<string[]>({ reducer: (_old, next) => next, default: () => [] }),
  approval: Annotation<{ approved: boolean; reviewer: string; comment?: string } | undefined>(),
  status: Annotation<"pending" | "executed" | "rejected">({ reducer: (_o, n) => n, default: () => "pending" }),
  log: Annotation<string[]>({ reducer: (old, next) => old.concat(next), default: () => [] }),
});
export type ChangeStateT = typeof ChangeState.State;

const HIGH_RISK = /\b(database|migration|schema|delete|drop|payments?|auth|production config|dns|firewall)\b/i;

export function classifyRisk(state: ChangeStateT) {
  const risk: "low" | "high" = HIGH_RISK.test(state.request) ? "high" : "low";
  return { risk, log: [`classify: ${risk} risk`] };
}

export function draftPlan(state: ChangeStateT) {
  const plan = [
    `Announce the change to the ${state.service} channel`,
    "Take a backup / snapshot",
    `Apply: ${state.request}`,
    "Verify dashboards for 15 minutes",
    "Rollback steps prepared and tested",
  ];
  return { plan, log: ["plan: drafted 5 steps"] };
}

/** interrupt() pauses the graph, persists state via the checkpointer and surfaces a payload to the caller. */
export function humanApproval(state: ChangeStateT) {
  const decision = interrupt({ question: `Approve high-risk change to ${state.service}?`, request: state.request, plan: state.plan }) as {
    approved: boolean;
    reviewer: string;
    comment?: string;
  };
  return new Command({
    update: { approval: decision, log: [`approval: ${decision.approved ? "approved" : "rejected"} by ${decision.reviewer}`] },
    goto: decision.approved ? "execute" : "reject",
  });
}

export function execute(state: ChangeStateT) {
  return { status: "executed" as const, log: [`execute: applied "${state.request}"`] };
}
export function reject() {
  return { status: "rejected" as const, log: ["reject: change cancelled"] };
}
export function notify(state: ChangeStateT) {
  return { log: [`notify: ${state.service} change ${state.status}`] };
}

export function buildChangeGraph(checkpointer: BaseCheckpointSaver) {
  return new StateGraph(ChangeState)
    .addNode("classify", classifyRisk)
    .addNode("draft_plan", draftPlan)
    .addNode("human_approval", humanApproval, { ends: ["execute", "reject"] })
    .addNode("execute", execute)
    .addNode("reject", reject)
    .addNode("notify", notify)
    .addEdge(START, "classify")
    .addConditionalEdges("classify", (s) => (s.risk === "high" ? "draft_plan" : "execute"), ["draft_plan", "execute"])
    .addEdge("draft_plan", "human_approval")
    .addEdge("execute", "notify")
    .addEdge("reject", "notify")
    .addEdge("notify", END)
    .compile({ checkpointer });
}

/** invoke() returns pending interrupts under `__interrupt__` at runtime; the result type doesn't declare it. */
export function getInterrupts(result: unknown): { value: unknown }[] {
  return (result as { __interrupt__?: { value: unknown }[] }).__interrupt__ ?? [];
}
