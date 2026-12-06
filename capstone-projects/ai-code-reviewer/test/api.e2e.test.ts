import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/api.module.js";

process.env.REPO_ROOT = path.resolve(import.meta.dirname, "../sample-repo");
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

describe("API (e2e)", () => {
  it("analyzes the repo", async () => {
    expect((await (await fetch(base + "/analyze")).json()).totals.files).toBe(3);
  });
  it("reviews a diff", async () => {
    const r = await (await post("/review", { diff: fs.readFileSync(path.join(process.env.REPO_ROOT!, "changes.diff"), "utf8") })).json();
    expect(r.verdict).toBe("Request changes");
  });
  it("generates tests and docs, rejects traversal", async () => {
    expect((await (await post("/tests", { file: "src/users.ts" })).json()).testFile).toBe("test/users.test.ts");
    expect((await (await fetch(base + "/docs")).json()).markdown).toMatch(/API Reference/);
    expect((await post("/explain", { file: "../../secret.txt" })).status).toBe(400);
    expect((await post("/review", {})).status).toBe(400);
  });
});
