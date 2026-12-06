import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/api.module.js";

process.env.RUNS_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "mad-api-"));
process.env.LLM_PROVIDER = "mock";
let app: INestApplication;
let base: string;
beforeAll(async () => {
  app = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication({ logger: false });
  await app.listen(0);
  base = await app.getUrl();
});
afterAll(async () => app.close());
const post = (p: string, body: unknown) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe("runs API (e2e)", () => {
  it("drives a run through both approval gates", async () => {
    const started = await (await post("/runs", { requirement: "A bookmark manager where users can create bookmarks with a url and tags, list bookmarks, and delete bookmarks." })).json();
    expect(started.waitingFor).toBe("architecture");
    const built = await (await post(`/runs/${started.runId}/approve`, { approved: true, reviewer: "lead" })).json();
    expect(built.waitingFor).toBe("release");
    const done = await (await post(`/runs/${started.runId}/approve`, { approved: true, reviewer: "rm" })).json();
    expect(done.status).toBe("released");
    expect((await (await fetch(`${base}/runs/${started.runId}/artifacts`)).json()).length).toBe(7);
    expect((await (await fetch(`${base}/runs/${started.runId}/evaluation`)).json()).criteriaCoveredPct).toBe(100);
  });
  it("validates input and reports unknown runs", async () => {
    expect((await post("/runs", { requirement: "short" })).status).toBe(400);
    expect((await fetch(`${base}/runs/does-not-exist`)).status).toBe(404);
    expect((await post("/runs/x/approve", { approved: "yes" })).status).toBe(400);
  });
});
