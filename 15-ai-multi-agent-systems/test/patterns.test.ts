import { describe, expect, it } from "vitest";
import { createPerformanceReviewer, createReliabilityReviewer, createSecurityReviewer, DETECTORS, triage } from "../src/agents/rule-specialists.js";
import { createTeam, loadTasks, runBenchmark } from "../src/benchmark.js";
import { score } from "../src/evaluate.js";
import { aggregate, blackboard, debate, parallel, pipeline, supervisor } from "../src/patterns/patterns.js";
import { CostMeter, type Finding, type Specialist } from "../src/types.js";

const tasks = loadTasks();
const team = createTeam(false);
const byId = Object.fromEntries(tasks.map((t) => [t.id, t]));

describe("specialists", () => {
  it("each detects its own issue types", async () => {
    const m = new CostMeter();
    const code = byId["orders-api"]!.code;
    expect((await createSecurityReviewer().review(code, [], m)).map((f) => f.issue)).toEqual(["sql-injection"]);
    expect((await createPerformanceReviewer().review(code, [], m)).map((f) => f.issue)).toContain("n-plus-one");
    expect((await createReliabilityReviewer().review(code, [], m)).map((f) => f.issue)).toEqual(["missing-error-handling"]);
    expect(m.calls).toBe(3);
  });
  it("detectors don't fire on safe code (except the deliberately noisy loop rule)", () => {
    const code = byId["pure-utils"]!.code;
    const fired = Object.values(DETECTORS).filter((d) => d.test(code)).map((d) => d.issue);
    expect(fired).toEqual(["inefficient-loop"]);
  });
});

describe("patterns", () => {
  it("aggregate merges duplicates and keeps the highest severity", () => {
    const f: Finding[] = [
      { issue: "x", severity: "low", agent: "a", evidence: "" },
      { issue: "x", severity: "high", agent: "b", evidence: "" },
    ];
    expect(aggregate(f)).toEqual([{ issue: "x", severity: "high", agent: "a+b", evidence: "" }]);
  });
  it("pipeline passes context so later agents don't repeat earlier findings", async () => {
    const dup: Specialist = { name: "dup", review: async (_c, ctx, m) => (m.add("dup", 1), ctx.some((f) => f.issue === "sql-injection") ? [] : [{ issue: "sql-injection", severity: "high", agent: "dup", evidence: "" }]) };
    const r = await pipeline(byId["orders-api"]!.code, [createSecurityReviewer(), dup]);
    expect(r.findings.filter((f) => f.issue === "sql-injection")).toHaveLength(1);
  });
  it("supervisor routes only to relevant specialists", async () => {
    expect(await triage("const x = 1 + 2;", new CostMeter())).toEqual([]);
    const r = await supervisor(byId["config-loader"]!.code, team.specialists);
    expect(r.notes![0]).toMatch(/security/);
    expect(r.notes![0]).not.toMatch(/reliability/);
  });
  it("debate removes the false-positive loop finding on pure code", async () => {
    const code = byId["pure-utils"]!.code;
    expect((await parallel(code, team.specialists)).findings.map((f) => f.issue)).toContain("inefficient-loop");
    const d = await debate(code, team.specialists);
    expect(d.findings).toEqual([]);
    expect(d.notes![0]).toMatch(/dropped inefficient-loop/);
  });
  it("blackboard reaches quiescence with a patch for every finding", async () => {
    const r = await blackboard(byId["upload-handler"]!.code, team.specialists);
    const findings = r.board.filter((e) => e.kind === "finding").map((e) => e.issue);
    const patches = r.board.filter((e) => e.kind === "patch").map((e) => e.issue);
    expect(findings.sort()).toEqual(patches.sort());
    expect(findings).toEqual(expect.arrayContaining(["command-injection", "sync-io"]));
  });
});

describe("benchmark", () => {
  it("scores precision/recall per task", () => {
    expect(score(byId["orders-api"]!, [{ issue: "sql-injection", severity: "high", agent: "a", evidence: "" }, { issue: "bogus", severity: "low", agent: "a", evidence: "" }])).toEqual({ tp: 1, fp: 1, fn: 2 });
  });
  it("shows the expected trade-offs between patterns", async () => {
    const rows = Object.fromEntries((await runBenchmark(tasks, team)).map((r) => [r.pattern, r]));
    expect(rows.single!.recall).toBeLessThan(0.6);            // generalist misses specialist issues
    expect(rows.parallel!.recall).toBe(1);                     // specialists together find everything
    expect(rows.debate!.precision).toBeGreaterThan(rows.parallel!.precision); // critic removes false positives
    expect(rows.supervisor!.tokens).toBeLessThan(rows.parallel!.tokens);      // routing saves tokens
    expect(rows.blackboard!.calls).toBeGreaterThan(rows.parallel!.calls);      // iteration costs more
  });
});
