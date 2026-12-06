import { BadRequestException, Body, Controller, Get, Inject, Module, Post } from "@nestjs/common";
import { z } from "zod";
import { CodeAssistant } from "./assistant.js";

export const ASSISTANT = Symbol("ASSISTANT");
const FileBody = z.object({ file: z.string().min(1).max(300) });
const ReviewBody = z.object({ files: z.array(z.string()).max(50).optional(), diff: z.string().max(500_000).optional() }).refine((b) => b.files || b.diff, "provide files or diff");

function wrap<T>(fn: () => Promise<T> | T): Promise<T> {
  return Promise.resolve()
    .then(fn)
    .catch((e: Error) => {
      throw new BadRequestException(e.message);
    });
}

@Controller()
export class AssistantController {
  constructor(@Inject(ASSISTANT) private readonly a: CodeAssistant) {}

  @Get("health")
  health() {
    return { status: "ok", repo: this.a.root, model: this.a.model.name };
  }
  @Get("analyze")
  analyze() {
    return this.a.analyze();
  }
  @Post("bugs")
  bugs(@Body() body: unknown) {
    const p = z.object({ file: z.string().optional() }).safeParse(body ?? {});
    if (!p.success) throw new BadRequestException("invalid body");
    return wrap(() => this.a.findBugs(p.data.file));
  }
  @Post("review")
  review(@Body() body: unknown) {
    const p = ReviewBody.safeParse(body);
    if (!p.success) throw new BadRequestException(p.error.issues.map((i) => i.message));
    return wrap(() => this.a.review(p.data));
  }
  @Post("explain")
  explain(@Body() body: unknown) {
    const p = FileBody.safeParse(body);
    if (!p.success) throw new BadRequestException("file is required");
    return wrap(async () => ({ explanation: await this.a.explain(p.data.file) }));
  }
  @Post("tests")
  tests(@Body() body: unknown) {
    const p = FileBody.safeParse(body);
    if (!p.success) throw new BadRequestException("file is required");
    return wrap(() => this.a.generateTests(p.data.file));
  }
  @Get("docs")
  docs() {
    return { markdown: this.a.generateDocs() };
  }
}

@Module({ controllers: [AssistantController], providers: [{ provide: ASSISTANT, useFactory: () => CodeAssistant.fromEnv() }] })
export class AppModule {}
