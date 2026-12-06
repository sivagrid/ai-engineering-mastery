import fs from "node:fs";
import path from "node:path";
import { Annotation, Command, END, interrupt, START, StateGraph, type BaseCheckpointSaver } from "@langchain/langgraph";
import type { AgentTeam } from "./agents/team.js";
import type { Approval, ArchitectureDoc, Artifact, LogEntry, Owner, Plan, QaReport, Review } from "./schemas.js";

/** Shared state. Reducers define how concurrent/parallel updates merge (Book 07/12). */
export const PlatformState = Annotation.Root({
  requirement: Annotation<string>(),
  plan: Annotation<Plan | undefined>(),
  architecture: Annotation<ArchitectureDoc | undefined>(),
  architectureFeedback: Annotation<string | undefined>(),
  // merge by path: a later version of a file replaces the earlier one
  artifacts: Annotation<Artifact[]>({
    reducer: (old, next) => {
      const map = new Map(old.map((a) => [a.path, a]));
      for (const a of next) map.set(a.path, a);
      return [...map.values()].sort((x, y) => x.path.localeCompare(y.path));
    },
    default: () => [],
  }),
  qaReport: Annotation<QaReport | undefined>(), // not "qa": node names must not equal state keys
  reviews: Annotation<Review[]>({ reducer: (o, n) => o.concat(n), default: () => [] }),
  approvals: Annotation<Approval[]>({ reducer: (o, n) => o.concat(n), default: () => [] }),
  iteration: Annotation<number>({ reducer: (o, n) => o + n, default: () => 0 }),
  status: Annotation<"running" | "awaiting_approval" | "released" | "rejected" | "failed">({ reducer: (_o, n) => n, default: () => "running" }),
  log: Annotation<LogEntry[]>({ reducer: (o, n) => o.concat(n), default: () => [] }),
});
export type State = typeof PlatformState.State;
type Update = Partial<State>;

export interface PlatformOptions {
  team: AgentTeam;
  checkpointer: BaseCheckpointSaver;
  runsDir: string;
  maxFixIterations?: number;
}

export function buildPlatformGraph(opts: PlatformOptions) {
  const { team, maxFixIterations = 3 } = opts;

  /** Wrap a node: time it, append a log entry to state, and mirror it to runs/<thread>/log.jsonl. */
  const logged =
    (node: string, fn: (s: State) => Promise<Update>) =>
    async (s: State, config?: { configurable?: { thread_id?: string } }): Promise<Update> => {
      const t0 = performance.now();
      const update = await fn(s);
      const entry: LogEntry = { at: new Date().toISOString(), node, agent: team.name, message: summarise(node, update), ms: Math.round(performance.now() - t0) };
      const thread = config?.configurable?.thread_id;
      if (thread) {
        const dir = path.join(opts.runsDir, thread);
        fs.mkdirSync(dir, { recursive: true });
        fs.appendFileSync(path.join(dir, "log.jsonl"), JSON.stringify(entry) + "\n");
      }
      return { ...update, log: [entry] };
    };

  const lastFindings = (s: State) => s.reviews.at(-1)?.findings ?? [];

  const planner = logged("planner", async (s) => ({ plan: await team.plan(s.requirement) }));
  const architect = logged("architect", async (s) => ({ architecture: await team.architect(s.requirement, s.plan!, s.architectureFeedback) }));
  const frontend = logged("frontend", async (s) => ({ artifacts: await team.frontend(s.architecture!, lastFindings(s)) }));
  const backend = logged("backend", async (s) => ({ artifacts: await team.backend(s.architecture!, lastFindings(s)) }));
  const qa = logged("qa", async (s) => {
    const r = await team.qa(s.plan!, s.architecture!, s.artifacts);
    return { qaReport: r.report, artifacts: r.artifacts };
  });
  const reviewer = logged("reviewer", async (s) => ({ reviews: [await team.review(s.plan!, s.architecture!, s.artifacts, s.qaReport!, s.iteration + 1)], iteration: 1 }));

  /** Human gate 1: approve (or send back) the plan + architecture before any code is generated. */
  const architectureGate = (s: State) => {
    const decision = interrupt({ stage: "architecture", plan: s.plan, architecture: s.architecture }) as Omit<Approval, "stage" | "at">;
    const approval: Approval = { ...decision, stage: "architecture", at: new Date().toISOString() };
    if (!decision.approved) return new Command({ update: { approvals: [approval], architectureFeedback: decision.comment ?? "rework requested" }, goto: "architect" });
    return new Command({ update: { approvals: [approval], status: "running" }, goto: ["frontend", "backend"] }); // parallel fan-out
  };

  /** After review: route fixes to the owning agents (bounded), or proceed to the release gate. */
  const routeAfterReview = (s: State): string[] => {
    const review = s.reviews.at(-1)!;
    if (review.approved || s.iteration >= maxFixIterations) return ["release_gate"];
    const owners = new Set<Owner>(review.findings.filter((f) => f.severity !== "minor").map((f) => f.owner));
    const targets = [...owners].filter((o) => o !== "qa");
    return targets.length ? targets : ["qa"];
  };

  /** Human gate 2: approve the release; on approval the workspace is written to disk. */
  const releaseGate = (s: State, config?: { configurable?: { thread_id?: string } }) => {
    const review = s.reviews.at(-1)!;
    const decision = interrupt({ stage: "release", approvedByReviewer: review.approved, openFindings: review.findings, iterations: s.iteration, artifacts: s.artifacts.map((a) => a.path) }) as Omit<Approval, "stage" | "at">;
    const approval: Approval = { ...decision, stage: "release", at: new Date().toISOString() };
    if (!decision.approved) return new Command({ update: { approvals: [approval], status: "rejected" }, goto: END });
    const thread = config?.configurable?.thread_id ?? "unknown";
    const ws = path.join(opts.runsDir, thread, "workspace");
    for (const a of s.artifacts) {
      const file = path.join(ws, a.path);
      if (!path.resolve(file).startsWith(path.resolve(ws))) continue; // never write outside the workspace
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, a.content);
    }
    return new Command({ update: { approvals: [approval], status: "released" }, goto: END });
  };

  return new StateGraph(PlatformState)
    .addNode("planner", planner)
    .addNode("architect", architect)
    .addNode("architecture_gate", architectureGate, { ends: ["architect", "frontend", "backend"] })
    .addNode("frontend", frontend)
    .addNode("backend", backend)
    .addNode("qa", qa)
    .addNode("reviewer", reviewer)
    .addNode("release_gate", releaseGate, { ends: [END] })
    .addEdge(START, "planner")
    .addEdge("planner", "architect")
    .addEdge("architect", "architecture_gate")
    .addEdge("frontend", "qa")
    .addEdge("backend", "qa")
    .addEdge("qa", "reviewer")
    .addConditionalEdges("reviewer", routeAfterReview, ["frontend", "backend", "qa", "release_gate"])
    .compile({ checkpointer: opts.checkpointer });
}

function summarise(node: string, u: Update): string {
  if (u.plan) return `${u.plan.stories.length} stories`;
  if (u.architecture) return `${u.architecture.endpoints.length} endpoints, ${u.architecture.components.length} components`;
  if (u.qaReport) return `${u.qaReport.coverage.length} criteria covered, ${u.qaReport.missing.length} missing`;
  if (u.reviews) return `iteration ${u.reviews[0]!.iteration}: ${u.reviews[0]!.findings.length} findings, approved=${u.reviews[0]!.approved}`;
  if (u.artifacts) return `${u.artifacts.length} artifacts: ${u.artifacts.map((a) => a.path).join(", ")}`;
  return node;
}
