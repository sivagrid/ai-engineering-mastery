import { randomUUID } from "node:crypto";
import { Body, Controller, Get, Header, Headers, HttpException, Inject, Module, Param, Post, Res, UnauthorizedException, ForbiddenException } from "@nestjs/common";
import type { Response } from "express";
import { z } from "zod";
import { buildGateway } from "../config.js";
import type { LlmGateway } from "../core/gateway.js";
import { GatewayError } from "../core/types.js";

export const GATEWAY = Symbol("GATEWAY");
export const API_KEYS = Symbol("API_KEYS");

const CompleteBody = z.object({
  model: z.string().optional(),
  system: z.string().max(20_000).optional(),
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1) })).min(1).max(100),
  maxTokens: z.number().int().min(1).max(64_000).optional(),
  requireJsonKeys: z.array(z.string()).max(50).optional(),
  cache: z.boolean().optional(),
});

/** RFC 9457 problem details. */
function problem(res: Response, status: number, code: string, detail: string, requestId: string, retryAfter?: number) {
  if (retryAfter) res.setHeader("Retry-After", String(retryAfter));
  res.status(status).type("application/problem+json").json({ type: `https://errors.example.com/${code}`, title: code, status, detail, requestId });
}

@Controller()
export class GatewayController {
  constructor(@Inject(GATEWAY) private readonly gateway: LlmGateway, @Inject(API_KEYS) private readonly keys: Map<string, string>) {}

  private tenant(auth?: string): string {
    const key = auth?.replace(/^Bearer\s+/i, "");
    if (!key) throw new UnauthorizedException("missing API key");
    const tenant = this.keys.get(key);
    if (!tenant) throw new UnauthorizedException("invalid API key");
    return tenant;
  }

  @Get("health")
  health() {
    return { status: "ok", breakers: Object.fromEntries([...this.gateway.breakers].map(([k, b]) => [k, b.state])) };
  }

  @Get("metrics")
  @Header("content-type", "text/plain; version=0.0.4")
  metrics() {
    return this.gateway.metrics.render();
  }

  @Get("v1/usage/:tenant")
  usage(@Param("tenant") tenant: string, @Headers("authorization") auth?: string) {
    if (this.tenant(auth) !== tenant) throw new ForbiddenException("you can only read your own tenant's usage");
    return this.gateway.quotas.usage(tenant);
  }

  @Post("v1/complete")
  async complete(@Body() body: unknown, @Res() res: Response, @Headers("authorization") auth?: string, @Headers("x-request-id") incomingId?: string) {
    const requestId = incomingId && /^[\w-]{1,64}$/.test(incomingId) ? incomingId : randomUUID();
    res.setHeader("x-request-id", requestId);
    let tenant: string;
    try {
      tenant = this.tenant(auth);
    } catch (e) {
      return problem(res, 401, "unauthorized", (e as HttpException).message, requestId);
    }
    const parsed = CompleteBody.safeParse(body);
    if (!parsed.success) return problem(res, 400, "invalid_request", parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "), requestId);
    try {
      const { trace, ...result } = await this.gateway.complete(parsed.data, { tenant, requestId });
      res.setHeader("server-timing", trace.spans.map((s) => `${s.name.replace(/[^\w]/g, "_")};dur=${s.durationMs}`).join(", "));
      return res.status(200).json(result);
    } catch (e) {
      if (e instanceof GatewayError) return problem(res, e.status, e.code, e.message, requestId, e.retryAfterSeconds);
      return problem(res, 500, "internal", "unexpected error", requestId);
    }
  }
}

@Module({
  controllers: [GatewayController],
  providers: [
    { provide: "BUILT", useFactory: () => buildGateway() },
    { provide: GATEWAY, useFactory: (b: ReturnType<typeof buildGateway>) => b.gateway, inject: ["BUILT"] },
    { provide: API_KEYS, useFactory: (b: ReturnType<typeof buildGateway>) => b.keys, inject: ["BUILT"] },
  ],
})
export class GatewayModule {}
