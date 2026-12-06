import { BadRequestException, Body, Controller, Get, Inject, Module, NotFoundException, Param, Post } from "@nestjs/common";
import { z } from "zod";
import { DevPlatform } from "./platform.js";

export const PLATFORM = Symbol("PLATFORM");
const StartBody = z.object({ requirement: z.string().trim().min(20).max(2000) });
const ApproveBody = z.object({ approved: z.boolean(), reviewer: z.string().min(1).max(100), comment: z.string().max(2000).optional() });
const RunId = /^[\w-]{1,64}$/;

@Controller("runs")
export class RunsController {
  constructor(@Inject(PLATFORM) private readonly platform: DevPlatform) {}

  private id(runId: string) {
    if (!RunId.test(runId)) throw new BadRequestException("invalid run id");
    return runId;
  }
  private async guard<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      const msg = (e as Error).message;
      if (/Unknown run/.test(msg)) throw new NotFoundException(msg);
      throw new BadRequestException(msg);
    }
  }

  @Get()
  list() {
    return this.platform.listRuns();
  }
  @Post()
  start(@Body() body: unknown) {
    const p = StartBody.safeParse(body);
    if (!p.success) throw new BadRequestException("requirement (20-2000 chars) is required");
    return this.guard(() => this.platform.start(p.data.requirement));
  }
  @Get(":id")
  status(@Param("id") id: string) {
    return this.guard(() => this.platform.status(this.id(id)));
  }
  @Post(":id/approve")
  approve(@Param("id") id: string, @Body() body: unknown) {
    const p = ApproveBody.safeParse(body);
    if (!p.success) throw new BadRequestException(p.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`));
    return this.guard(() => this.platform.approve(this.id(id), p.data));
  }
  @Get(":id/artifacts")
  artifacts(@Param("id") id: string) {
    return this.guard(async () => (await this.platform.state(this.id(id))).artifacts);
  }
  @Get(":id/evaluation")
  evaluation(@Param("id") id: string) {
    return this.guard(() => this.platform.evaluate(this.id(id)));
  }
  @Get(":id/log")
  log(@Param("id") id: string) {
    return this.guard(async () => (await this.platform.state(this.id(id))).log);
  }
}

@Module({ controllers: [RunsController], providers: [{ provide: PLATFORM, useFactory: () => DevPlatform.fromEnv() }] })
export class AppModule {}
