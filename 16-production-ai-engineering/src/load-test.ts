/** Tiny load test against the in-process gateway with injected failures: npm run load */
import { LlmGateway } from "./core/gateway.js";
import { MockProvider, randomFailures } from "./providers/mock.js";

process.env.GATEWAY_LOG = "off";
const primary = new MockProvider("primary", { latencyMs: 15, fail: randomFailures(0.3) });
const fallback = new MockProvider("fallback", { latencyMs: 25 });
const gw = new LlmGateway({
  routes: [{ provider: primary, model: "mock-1" }, { provider: fallback, model: "mock-1" }],
  ratePerMinute: 10_000, dailyTokenQuota: 10_000_000, cacheTtlMs: 60_000,
  retry: { attempts: 2, baseDelayMs: 5, maxDelayMs: 20 }, breakerThreshold: 50,
});
const N = 300;
let ok = 0, failed = 0;
const started = performance.now();
await Promise.all(Array.from({ length: N }, async (_, i) => {
  try {
    await gw.complete({ messages: [{ role: "user", content: `question ${i % 60}` }] }, { tenant: "load", requestId: `r${i}` });
    ok++;
  } catch { failed++; }
}));
const secs = (performance.now() - started) / 1000;
console.log(`requests=${N} ok=${ok} failed=${failed} throughput=${(N / secs).toFixed(0)} req/s`);
console.log(`cache hits=${gw.cache.hits} coalesced=${gw.metrics.get("gateway_coalesced_total", { tenant: "load" })} primary calls=${primary.calls} fallback calls=${fallback.calls}`);
console.log(gw.metrics.render().split("\n").filter((l) => /retries|fallbacks|cache|latency|errors/.test(l)).join("\n"));
