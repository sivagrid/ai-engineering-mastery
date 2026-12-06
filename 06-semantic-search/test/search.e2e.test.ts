import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module.js";
import { evaluate, type Qrel } from "../src/eval/metrics.js";
import { SearchService } from "../src/search/search.service.js";

let app: INestApplication;
let base: string;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication({ logger: false });
  await app.listen(0);
  base = await app.getUrl();
});
afterAll(async () => app.close());

describe("Search API (e2e)", () => {
  it("GET /health", async () => {
    const res = await fetch(`${base}/health`);
    expect(await res.json()).toEqual({ status: "ok", documents: 25 });
  });

  it("GET /search returns ranked hits", async () => {
    const res = await fetch(`${base}/search?q=rollback%20production%20deployment&k=3`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.mode).toBe("hybrid");
    expect(body.results).toHaveLength(3);
    expect(body.results[0].id).toBe("d01");
    expect(body.results[0]).toHaveProperty("snippet");
  });

  it("supports modes and tag filters", async () => {
    const body = await (await fetch(`${base}/search?q=postgres%20slow&mode=bm25&tag=db`)).json();
    expect(body.results.every((r: { tags: string[] }) => r.tags.includes("db"))).toBe(true);
  });

  it("validates input with 400", async () => {
    expect((await fetch(`${base}/search?q=`)).status).toBe(400);
    expect((await fetch(`${base}/search?q=x&mode=magic`)).status).toBe(400);
    expect((await fetch(`${base}/search?q=x&k=500`)).status).toBe(400);
  });

  it("GET /documents/:id returns 404 for unknown ids", async () => {
    expect((await fetch(`${base}/documents/d01`)).status).toBe(200);
    expect((await fetch(`${base}/documents/nope`)).status).toBe(404);
  });

  it("hybrid search is at least as good as either single method on the labelled queries", async () => {
    const service = app.get(SearchService);
    const qrels: Qrel[] = JSON.parse(fs.readFileSync(fileURLToPath(new URL("../data/queries.json", import.meta.url)), "utf8"));
    const score = async (mode: "bm25" | "vector" | "hybrid") => (await evaluate(qrels, async (q) => (await service.rank(q, mode, 10)).map((r) => r.id))).recallAt5;
    const [bm25, vector, hybrid] = [await score("bm25"), await score("vector"), await score("hybrid")];
    expect(hybrid).toBeGreaterThanOrEqual(Math.max(bm25, vector));
    expect(hybrid).toBeGreaterThan(0.9);
  });
});
