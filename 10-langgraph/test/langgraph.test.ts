import { Command, MemorySaver } from "@langchain/langgraph";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildChangeGraph, getInterrupts } from "../src/change-approval.js";
import { FileCheckpointSaver } from "../src/file-checkpointer.js";
import { buildReviewLoop, commitMessageReviewer, rulesWriter } from "../src/review-loop.js";

const cfg = (thread: string) => ({ configurable: { thread_id: thread } });

describe("change-approval graph", () => {
  it("low-risk changes skip approval and execute", async () => {
    const graph = buildChangeGraph(new MemorySaver());
    const out = await graph.invoke({ request: "bump log level to debug", service: "search" }, cfg("t-low"));
    expect(out.risk).toBe("low");
    expect(out.status).toBe("executed");
    expect(out.log).toEqual(["classify: low risk", 'execute: applied "bump log level to debug"', "notify: search change executed"]);
  });

  it("high-risk changes pause for human approval and resume with Command", async () => {
    const graph = buildChangeGraph(new MemorySaver());
    const first = await graph.invoke({ request: "run database migration 042", service: "payments" }, cfg("t-high"));
    expect(getInterrupts(first)[0]?.value).toMatchObject({ question: expect.stringContaining("payments") });
    const paused = await graph.getState(cfg("t-high"));
    expect(paused.next).toEqual(["human_approval"]);
    expect(paused.values.status).toBe("pending");

    const done = await graph.invoke(new Command({ resume: { approved: true, reviewer: "dba-on-call" } }), cfg("t-high"));
    expect(done.status).toBe("executed");
    expect(done.log).toContain("approval: approved by dba-on-call");
  });

  it("rejection routes to the reject node", async () => {
    const graph = buildChangeGraph(new MemorySaver());
    await graph.invoke({ request: "drop table legacy_orders", service: "orders" }, cfg("t-rej"));
    const done = await graph.invoke(new Command({ resume: { approved: false, reviewer: "lead" } }), cfg("t-rej"));
    expect(done.status).toBe("rejected");
  });

  it("keeps a state history for time travel", async () => {
    const graph = buildChangeGraph(new MemorySaver());
    await graph.invoke({ request: "rotate dns records", service: "edge" }, cfg("t-hist"));
    const history = [];
    for await (const snapshot of graph.getStateHistory(cfg("t-hist"))) history.push(snapshot);
    expect(history.length).toBeGreaterThanOrEqual(3);
    expect(history.at(-1)!.values.log ?? []).toEqual([]); // oldest checkpoint = initial input
  });

  it("FileCheckpointSaver survives a 'process restart' while waiting for approval", async () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "lg-")), "checkpoints.json");
    await buildChangeGraph(new FileCheckpointSaver(file)).invoke({ request: "change auth token ttl", service: "auth" }, cfg("t-file"));
    expect(fs.existsSync(file)).toBe(true);
    // new saver instance + new graph = simulated restart
    const restarted = buildChangeGraph(new FileCheckpointSaver(file));
    expect((await restarted.getState(cfg("t-file"))).next).toEqual(["human_approval"]);
    const done = await restarted.invoke(new Command({ resume: { approved: true, reviewer: "security" } }), cfg("t-file"));
    expect(done.status).toBe("executed");
  });
});

describe("review loop (cycles)", () => {
  it("iterates until the reviewer approves", async () => {
    const out = await buildReviewLoop(rulesWriter, commitMessageReviewer).invoke({ task: "Fix rounding of shipping fees" });
    expect(out.approved).toBe(true);
    expect(out.draft).toBe("OPS-42: Fix rounding of shipping fees");
    expect(out.iterations).toBe(2);
  });
  it("stops at the iteration budget", async () => {
    const stubborn = async () => ({ approved: false, feedback: ["never good enough"] });
    const out = await buildReviewLoop(rulesWriter, stubborn, 3).invoke({ task: "x" });
    expect(out.approved).toBe(false);
    expect(out.iterations).toBe(3);
  });
});
