import Anthropic from "@anthropic-ai/sdk";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Command } from "@langchain/langgraph";
import { ClaudeTeam } from "./agents/claude-team.js";
import { TemplateTeam, type AgentTeam } from "./agents/team.js";
import { FileCheckpointSaver } from "./file-checkpointer.js";
import { buildPlatformGraph, type State } from "./graph.js";

export interface RunStatus {
  runId: string;
  status: State["status"];
  waitingFor?: "architecture" | "release";
  pending?: unknown;
  iteration: number;
  artifacts: string[];
  lastReview?: State["reviews"][number];
}

export interface Evaluation {
  runId: string;
  status: State["status"];
  storiesCoveredPct: number;
  criteriaCoveredPct: number;
  openBlockingFindings: number;
  iterations: number;
  humanApprovals: number;
  artifacts: number;
  agentCalls: number;
  totalMs: number;
}

export function createTeam(env: NodeJS.ProcessEnv = process.env): AgentTeam {
  if (env.LLM_PROVIDER === "anthropic") {
    if (!env.ANTHROPIC_API_KEY) throw new Error("LLM_PROVIDER=anthropic requires ANTHROPIC_API_KEY");
    return new ClaudeTeam(new Anthropic({ apiKey: env.ANTHROPIC_API_KEY }), env.ANTHROPIC_MODEL || "claude-opus-5-5");
  }
  return new TemplateTeam();
}

/** Application service: start runs, inspect them, approve gates, evaluate. Runs survive restarts (file checkpoints). */
export class DevPlatform {
  private readonly graph: ReturnType<typeof buildPlatformGraph>;

  constructor(readonly runsDir: string, team: AgentTeam = createTeam(), maxFixIterations = 3) {
    fs.mkdirSync(runsDir, { recursive: true });
    this.graph = buildPlatformGraph({ team, checkpointer: new FileCheckpointSaver(path.join(runsDir, "checkpoints.json")), runsDir, maxFixIterations });
  }

  static fromEnv(env: NodeJS.ProcessEnv = process.env) {
    return new DevPlatform(path.resolve(env.RUNS_DIR ?? "runs"), createTeam(env), Number(env.MAX_FIX_ITERATIONS ?? 3));
  }

  private cfg(runId: string) {
    return { configurable: { thread_id: runId }, recursionLimit: 60 };
  }

  async start(requirement: string, runId = `run-${randomUUID().slice(0, 8)}`): Promise<RunStatus> {
    await this.graph.invoke({ requirement }, this.cfg(runId));
    return this.status(runId);
  }

  async approve(runId: string, decision: { approved: boolean; reviewer: string; comment?: string }): Promise<RunStatus> {
    const current = await this.status(runId);
    if (!current.waitingFor) throw new Error(`Run ${runId} is not waiting for approval (status: ${current.status})`);
    await this.graph.invoke(new Command({ resume: decision }), this.cfg(runId));
    return this.status(runId);
  }

  async state(runId: string): Promise<State> {
    const snap = await this.graph.getState(this.cfg(runId));
    if (!snap.values || !("requirement" in snap.values)) throw new Error(`Unknown run ${runId}`);
    return snap.values as State;
  }

  async status(runId: string): Promise<RunStatus> {
    const snap = await this.graph.getState(this.cfg(runId));
    const values = snap.values as State;
    if (!values?.requirement) throw new Error(`Unknown run ${runId}`);
    const pending = snap.tasks.flatMap((t) => t.interrupts ?? []).map((i) => i.value as { stage: "architecture" | "release" })[0];
    return {
      runId,
      status: pending ? "awaiting_approval" : values.status,
      ...(pending ? { waitingFor: pending.stage, pending } : {}),
      iteration: values.iteration,
      artifacts: values.artifacts.map((a) => a.path),
      ...(values.reviews.length ? { lastReview: values.reviews.at(-1)! } : {}),
    };
  }

  async evaluate(runId: string): Promise<Evaluation> {
    const s = await this.state(runId);
    const stories = s.plan?.stories ?? [];
    const criteria = stories.flatMap((st) => st.acceptance.map((c) => `${st.id}:${c}`));
    const covered = new Set((s.qaReport?.coverage ?? []).filter((c) => c.testedBy.length).map((c) => `${c.storyId}:${c.criteria}`));
    const storiesCovered = stories.filter((st) => st.acceptance.every((c) => covered.has(`${st.id}:${c}`))).length;
    const last = s.reviews.at(-1);
    return {
      runId,
      status: s.status,
      storiesCoveredPct: stories.length ? Math.round((storiesCovered / stories.length) * 100) : 0,
      criteriaCoveredPct: criteria.length ? Math.round((covered.size / criteria.length) * 100) : 0,
      openBlockingFindings: last?.findings.filter((f) => f.severity !== "minor").length ?? 0,
      iterations: s.iteration,
      humanApprovals: s.approvals.length,
      artifacts: s.artifacts.length,
      agentCalls: s.log.length,
      totalMs: s.log.reduce((t, e) => t + e.ms, 0),
    };
  }

  listRuns(): string[] {
    return fs.existsSync(this.runsDir) ? fs.readdirSync(this.runsDir).filter((d) => fs.existsSync(path.join(this.runsDir, d, "log.jsonl"))) : [];
  }
}
