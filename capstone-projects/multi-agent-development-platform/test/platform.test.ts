import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseRequirement, TemplateTeam } from "../src/agents/team.js";
import { DevPlatform } from "../src/platform.js";
import type { Review } from "../src/schemas.js";

const REQ = "A task tracker where users can create tasks with a title and due date, list tasks, and mark tasks as done.";
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "mad-"));
const ok = (reviewer = "lead") => ({ approved: true, reviewer });

describe("agents (template team)", () => {
  it("parses requirements into entity, fields and operations", () => {
    expect(parseRequirement(REQ)).toEqual({ entity: "task", plural: "tasks", fields: ["title", "due date"], ops: ["create", "list", "done"] });
    expect(() => parseRequirement("make it good")).toThrow(/understands requirements like/);
  });
  it("architect maps stories to endpoints and typed fields", async () => {
    const team = new TemplateTeam();
    const arch = await team.architect(REQ, await team.plan(REQ));
    expect(arch.entity.fields).toEqual([{ name: "title", type: "string" }, { name: "dueDate", type: "date" }]);
    expect(arch.endpoints.map((e) => `${e.method} ${e.path}`)).toEqual(["POST /api/tasks", "GET /api/tasks", "PATCH /api/tasks/:id/done"]);
  });
});

describe("orchestration", () => {
  it("pauses at the architecture gate, builds in parallel, fixes review findings and releases", async () => {
    const dir = tmp();
    const p = new DevPlatform(dir, new TemplateTeam());
    let s = await p.start(REQ, "r1");
    expect(s).toMatchObject({ status: "awaiting_approval", waitingFor: "architecture", artifacts: [] });
    s = await p.approve("r1", ok());
    expect(s.waitingFor).toBe("release");
    expect(s.iteration).toBe(2); // iteration 1 found missing validation, backend fixed it
    const state = await p.state("r1");
    expect(state.reviews[0]!.findings[0]!.message).toMatch(/validation/);
    expect(state.reviews[1]!.approved).toBe(true);
    const nodes = state.log.map((l) => l.node);
    expect(nodes.slice(0, 2)).toEqual(["planner", "architect"]);
    expect(nodes.slice(2, 4).sort()).toEqual(["backend", "frontend"]); // parallel fan-out
    expect(nodes.filter((n) => n === "backend")).toHaveLength(2);
    s = await p.approve("r1", ok("release-manager"));
    expect(s.status).toBe("released");
    expect(fs.existsSync(path.join(dir, "r1/workspace/api/src/tasks.routes.ts"))).toBe(true);
    expect(fs.readFileSync(path.join(dir, "r1/log.jsonl"), "utf8").trim().split("\n").length).toBe(state.log.length);
  });

  it("architecture rejection sends feedback back to the architect", async () => {
    const p = new DevPlatform(tmp(), new TemplateTeam());
    await p.start(REQ, "r2");
    const s = await p.approve("r2", { approved: false, reviewer: "lead", comment: "use pagination on list" });
    expect(s.waitingFor).toBe("architecture");
    const st = await p.state("r2");
    expect(st.architecture!.decisions.at(-1)).toMatch(/pagination/);
    expect(st.approvals[0]!.approved).toBe(false);
  });

  it("release rejection ends the run without writing a workspace", async () => {
    const dir = tmp();
    const p = new DevPlatform(dir, new TemplateTeam());
    await p.start(REQ, "r3");
    await p.approve("r3", ok());
    const s = await p.approve("r3", { approved: false, reviewer: "rm", comment: "not this sprint" });
    expect(s.status).toBe("rejected");
    expect(fs.existsSync(path.join(dir, "r3/workspace"))).toBe(false);
  });

  it("bounds the fix loop when the reviewer never approves", async () => {
    class Stubborn extends TemplateTeam {
      override async review(...args: Parameters<TemplateTeam["review"]>): Promise<Review> {
        return { iteration: args[4], approved: false, findings: [{ severity: "major", owner: "frontend", path: "web", message: "never good enough" }] };
      }
    }
    const p = new DevPlatform(tmp(), new Stubborn(), 3);
    await p.start(REQ, "r4");
    const s = await p.approve("r4", ok());
    expect(s.waitingFor).toBe("release");
    expect(s.iteration).toBe(3);
    expect((await p.evaluate("r4")).openBlockingFindings).toBe(1);
  });

  it("persists across a restart while waiting for approval", async () => {
    const dir = tmp();
    await new DevPlatform(dir, new TemplateTeam()).start(REQ, "r5");
    const restarted = new DevPlatform(dir, new TemplateTeam());
    expect((await restarted.status("r5")).waitingFor).toBe("architecture");
    expect((await restarted.approve("r5", ok())).waitingFor).toBe("release");
  });

  it("evaluates a released run and rejects approval when not waiting", async () => {
    const p = new DevPlatform(tmp(), new TemplateTeam());
    await p.start(REQ, "r6");
    await p.approve("r6", ok());
    await p.approve("r6", ok());
    expect(await p.evaluate("r6")).toMatchObject({ status: "released", storiesCoveredPct: 100, criteriaCoveredPct: 100, openBlockingFindings: 0, humanApprovals: 2 });
    await expect(p.approve("r6", ok())).rejects.toThrow(/not waiting/);
    await expect(p.status("nope")).rejects.toThrow(/Unknown run/);
  });
});
