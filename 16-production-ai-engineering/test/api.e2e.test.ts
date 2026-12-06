import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GatewayModule } from "../src/api/gateway.module.js";

process.env.GATEWAY_LOG = "off";
process.env.GATEWAY_KEYS = "k-acme:acme,k-globex:globex";
process.env.MOCK_LATENCY_MS = "0";
let app: INestApplication;
let base: string;
beforeAll(async () => {
  app = (await Test.createTestingModule({ imports: [GatewayModule] }).compile()).createNestApplication({ logger: false });
  await app.listen(0);
  base = await app.getUrl();
});
afterAll(async () => app.close());

const complete = (body: unknown, key?: string) =>
  fetch(`${base}/v1/complete`, { method: "POST", headers: { "content-type": "application/json", ...(key ? { authorization: `Bearer ${key}` } : {}) }, body: JSON.stringify(body) });

describe("gateway API (e2e)", () => {
  it("rejects missing or invalid API keys with problem details", async () => {
    const res = await complete({ messages: [{ role: "user", content: "hi" }] });
    expect(res.status).toBe(401);
    expect(res.headers.get("content-type")).toMatch(/problem\+json/);
    expect((await complete({ messages: [{ role: "user", content: "hi" }] }, "nope")).status).toBe(401);
  });
  it("validates the body", async () => {
    const res = await complete({ messages: [] }, "k-acme");
    expect(res.status).toBe(400);
    expect((await res.json()).detail).toMatch(/messages/);
  });
  it("completes, returns usage, request id and server-timing", async () => {
    const res = await complete({ messages: [{ role: "user", content: "Summarise our refund policy for jane@x.io" }] }, "k-acme");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ provider: "mock", cached: false, guardrails: { inputRedactions: 1 } });
    expect(res.headers.get("x-request-id")).toBeTruthy();
    expect(res.headers.get("server-timing")).toMatch(/provider_mock/);
  });
  it("exposes per-tenant usage only to that tenant", async () => {
    expect((await fetch(`${base}/v1/usage/acme`, { headers: { authorization: "Bearer k-acme" } })).status).toBe(200);
    expect((await fetch(`${base}/v1/usage/acme`, { headers: { authorization: "Bearer k-globex" } })).status).toBe(403);
  });
  it("serves Prometheus metrics and health", async () => {
    expect(await (await fetch(`${base}/metrics`)).text()).toMatch(/gateway_requests_total\{tenant="acme"\}/);
    expect((await (await fetch(`${base}/health`)).json()).status).toBe("ok");
  });
});
