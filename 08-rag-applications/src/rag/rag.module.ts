import { BadRequestException, Body, Controller, Get, Inject, Module, Post, Query, type OnModuleInit } from "@nestjs/common";
import { z } from "zod";
import { loadConfig } from "./config.js";
import { RagPipeline } from "./pipeline.js";

export const RAG_PIPELINE = Symbol("RAG_PIPELINE");

const AskBody = z.object({ question: z.string().trim().min(3).max(1000), k: z.number().int().min(1).max(20).optional() });

@Controller()
export class RagController implements OnModuleInit {
  constructor(@Inject(RAG_PIPELINE) private readonly rag: RagPipeline) {}

  async onModuleInit() {
    await this.rag.ingestDirectory();
  }

  @Get("health")
  health() {
    return { status: "ok", ...this.rag.stats };
  }

  @Post("ask")
  async ask(@Body() body: unknown) {
    const parsed = AskBody.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`));
    return this.rag.ask(parsed.data.question, parsed.data.k);
  }

  @Post("ingest")
  async ingest() {
    return this.rag.ingestDirectory();
  }

  @Get("chunks")
  chunks(@Query("docId") docId?: string) {
    return this.rag.listChunks(docId);
  }
}

@Module({
  controllers: [RagController],
  providers: [{ provide: RAG_PIPELINE, useFactory: () => RagPipeline.fromConfig(loadConfig()) }],
})
export class RagModule {}
