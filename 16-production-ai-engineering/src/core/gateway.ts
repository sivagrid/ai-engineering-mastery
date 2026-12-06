import { ResponseCache } from "./cache.js";
import { detectInjection, redactPii, validateJsonKeys } from "./guardrails.js";
import { QuotaTracker, TokenBucketLimiter } from "./limits.js";
import { logEvent, Metrics, Trace } from "./observability.js";
import { costUsd } from "./pricing.js";
import { CircuitBreaker, withRetry, withTimeout } from "./resilience.js";
import { GatewayError, ProviderError, type GatewayRequest, type GatewayResponse, type Provider, type RequestContext } from "./types.js";

export interface Route {
  provider: Provider;
  model: string;
}

export interface GatewayOptions {
  routes: Route[]; // primary first, then fallbacks
  ratePerMinute: number;
  dailyTokenQuota: number;
  cacheTtlMs: number;
  maxInputChars?: number;
  timeoutMs?: number;
  retry?: { attempts: number; baseDelayMs: number; maxDelayMs: number; sleep?: (ms: number) => Promise<void> };
  blockInjection?: boolean;
  breakerThreshold?: number;
  breakerCooldownMs?: number;
}

/**
 * The request pipeline every LLM call goes through:
 *   validate → rate limit → quota → input guardrails → cache → [route: breaker → timeout → retry] → fallbacks
 *   → output guardrails → meter cost → cache store → metrics/trace
 */
export class LlmGateway {
  readonly metrics = new Metrics();
  readonly quotas: QuotaTracker;
  readonly cache: ResponseCache;
  private readonly limiter: TokenBucketLimiter;
  readonly breakers: Map<string, CircuitBreaker>;

  constructor(private readonly opts: GatewayOptions) {
    if (!opts.routes.length) throw new Error("LlmGateway needs at least one route");
    this.limiter = new TokenBucketLimiter(opts.ratePerMinute);
    this.quotas = new QuotaTracker(opts.dailyTokenQuota);
    this.cache = new ResponseCache(opts.cacheTtlMs);
    this.breakers = new Map(opts.routes.map((r) => [`${r.provider.name}:${r.model}`, new CircuitBreaker(`${r.provider.name}:${r.model}`, opts.breakerThreshold ?? 5, opts.breakerCooldownMs ?? 30_000)]));
  }

  /** In-flight requests by cache key: concurrent identical requests share one upstream call ("single-flight"). */
  private readonly inflight = new Map<string, Promise<GatewayResponse>>();

  async complete(raw: GatewayRequest, ctx: RequestContext): Promise<GatewayResponse & { trace: Trace }> {
    if (raw.cache === false) return this.execute(raw, ctx);
    const key = this.cache.key(ctx.tenant, raw.model ?? this.opts.routes[0]!.model, { ...raw, messages: raw.messages.map((m) => ({ ...m, content: redactPii(m.content).text })) });
    const pending = this.inflight.get(key);
    if (pending) {
      this.metrics.inc("gateway_coalesced_total", { tenant: ctx.tenant });
      const shared = await pending;
      return { ...shared, cached: true, requestId: ctx.requestId, trace: new Trace(ctx.requestId) };
    }
    const p = this.execute(raw, ctx);
    this.inflight.set(key, p);
    try {
      return await p;
    } finally {
      this.inflight.delete(key);
    }
  }

  private async execute(raw: GatewayRequest, ctx: RequestContext): Promise<GatewayResponse & { trace: Trace }> {
    const started = performance.now();
    const trace = new Trace(ctx.requestId);
    const labels = { tenant: ctx.tenant };
    this.metrics.inc("gateway_requests_total", labels);
    try {
      // 1. admission control
      const wait = this.limiter.take(ctx.tenant);
      if (wait > 0) throw new GatewayError("rate limit exceeded", 429, "rate_limited", wait);
      if (this.quotas.remaining(ctx.tenant) <= 0) throw new GatewayError("daily token quota exhausted", 429, "quota_exhausted", 3600);
      const inputChars = JSON.stringify(raw.messages).length + (raw.system?.length ?? 0);
      if (inputChars > (this.opts.maxInputChars ?? 100_000)) throw new GatewayError("input too large", 413, "input_too_large");

      // 2. input guardrails (redact before anything leaves the process or is cached/logged)
      let inputRedactions = 0;
      const messages = raw.messages.map((m) => {
        const r = redactPii(m.content);
        inputRedactions += r.count;
        return { ...m, content: r.text };
      });
      const injectionSuspected = messages.some((m) => m.role === "user" && detectInjection(m.content));
      if (injectionSuspected) {
        this.metrics.inc("gateway_injection_suspected_total", labels);
        if (this.opts.blockInjection) throw new GatewayError("request blocked by prompt-injection policy", 400, "injection_blocked");
      }
      const req: GatewayRequest = { ...raw, messages };

      // 3. cache
      const primaryModel = raw.model ?? this.opts.routes[0]!.model;
      const cacheKey = this.cache.key(ctx.tenant, primaryModel, req);
      if (raw.cache !== false) {
        const hit = this.cache.get(cacheKey);
        if (hit) {
          this.metrics.inc("gateway_cache_hits_total", labels);
          return { ...hit, cached: true, requestId: ctx.requestId, latencyMs: Math.round(performance.now() - started), trace };
        }
      }

      // 4. provider call with breaker, timeout, retry, fallback chain
      const routes = raw.model ? [{ ...this.opts.routes[0]!, model: raw.model }, ...this.opts.routes.slice(1)] : this.opts.routes;
      let lastError: unknown;
      for (const route of routes) {
        const breaker = this.breakers.get(`${route.provider.name}:${route.model}`) ?? new CircuitBreaker(route.model);
        if (!breaker.canRequest()) {
          this.metrics.inc("gateway_breaker_open_total", { route: route.model });
          continue;
        }
        try {
          const res = await trace.span(`provider:${route.provider.name}`, () =>
            withRetry(
              (attempt) => {
                if (attempt > 1) this.metrics.inc("gateway_retries_total", { route: route.model });
                return withTimeout((signal) => route.provider.complete(req, route.model, signal), this.opts.timeoutMs ?? 60_000);
              },
              this.opts.retry ?? { attempts: 3, baseDelayMs: 200, maxDelayMs: 4_000 },
            ),
            { model: route.model },
          );
          breaker.onSuccess();

          // 5. output guardrails
          const out = redactPii(res.text);
          if (raw.requireJsonKeys?.length) {
            const problem = validateJsonKeys(out.text, raw.requireJsonKeys);
            if (problem) throw new GatewayError(`output validation failed: ${problem}`, 502, "invalid_output");
          }

          // 6. metering
          const cost = costUsd(res.model, res.inputTokens, res.outputTokens);
          this.quotas.record(ctx.tenant, res.inputTokens + res.outputTokens, cost);
          this.metrics.inc("gateway_tokens_total", { ...labels, direction: "input" }, res.inputTokens);
          this.metrics.inc("gateway_tokens_total", { ...labels, direction: "output" }, res.outputTokens);
          if (route !== routes[0]) this.metrics.inc("gateway_fallbacks_total", { to: route.model });

          const response: GatewayResponse = {
            text: out.text,
            model: res.model,
            provider: route.provider.name,
            cached: false,
            usage: { inputTokens: res.inputTokens, outputTokens: res.outputTokens, costUsd: Number(cost.toFixed(6)) },
            guardrails: { inputRedactions, outputRedactions: out.count, injectionSuspected },
            requestId: ctx.requestId,
            latencyMs: Math.round(performance.now() - started),
          };
          if (raw.cache !== false) this.cache.set(cacheKey, response);
          this.metrics.observeLatency(response.latencyMs);
          logEvent("llm_request", { requestId: ctx.requestId, tenant: ctx.tenant, provider: route.provider.name, model: res.model, inputTokens: res.inputTokens, outputTokens: res.outputTokens, costUsd: response.usage.costUsd, latencyMs: response.latencyMs, redactions: inputRedactions });
          return { ...response, trace };
        } catch (e) {
          if (e instanceof GatewayError) throw e;
          breaker.onFailure();
          lastError = e;
          this.metrics.inc("gateway_provider_errors_total", { route: route.model });
          if (e instanceof ProviderError && !e.retryable) break; // e.g. 400s/refusals: falling back won't help
        }
      }
      throw new GatewayError(`all providers failed: ${(lastError as Error)?.message ?? "circuit open"}`, 503, "upstream_unavailable", 30);
    } catch (e) {
      const err = e instanceof GatewayError ? e : new GatewayError((e as Error).message, 500, "internal");
      this.metrics.inc("gateway_errors_total", { ...labels, code: err.code });
      logEvent("llm_request_failed", { requestId: ctx.requestId, tenant: ctx.tenant, code: err.code, status: err.status });
      throw err;
    }
  }
}
