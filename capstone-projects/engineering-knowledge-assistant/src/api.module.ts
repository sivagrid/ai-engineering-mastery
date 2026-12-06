import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { BadRequestException, Body, Controller, Delete, Get, Header, Inject, Module, NotFoundException, Param, Post, Query, Sse, type MessageEvent, type OnModuleInit } from "@nestjs/common";
import { Observable } from "rxjs";
import { z } from "zod";
import { KnowledgeAssistant, type Turn } from "./assistant.js";

export const ASSISTANT = Symbol("ASSISTANT");

/** In-memory chat sessions (swap for Redis/DB in production). Keeps the last 10 turns. */
export class SessionStore {
  private sessions = new Map<string, Turn[]>();
  get(id: string): Turn[] {
    return this.sessions.get(id) ?? [];
  }
  append(id: string, ...turns: Turn[]) {
    this.sessions.set(id, [...this.get(id), ...turns].slice(-10));
  }
}

const ChatBody = z.object({ sessionId: z.string().regex(/^[\w-]{1,64}$/).optional(), message: z.string().trim().min(2).max(2000) });
const UploadBody = z.object({ filename: z.string().regex(/^[\w .()-]{1,120}\.(md|markdown|txt|pdf)$/i, "filename must end in .md, .txt or .pdf"), contentBase64: z.string().min(1).max(15_000_000) });

const UI = fileURLToPath(new URL("../public/index.html", import.meta.url));

@Controller()
export class AssistantController implements OnModuleInit {
  private readonly sessions = new SessionStore();
  constructor(@Inject(ASSISTANT) private readonly assistant: KnowledgeAssistant) {}

  async onModuleInit() {
    if (!(await this.assistant.load())) {
      await this.assistant.ingestDirectory();
      this.assistant.save();
    }
  }

  @Get()
  @Header("content-type", "text/html; charset=utf-8")
  ui() {
    return fs.readFileSync(UI, "utf8");
  }

  @Get("health")
  health() {
    return { status: "ok", model: this.assistant.model.name, ...this.assistant.stats() };
  }

  @Get("documents")
  documents() {
    return this.assistant.listDocuments();
  }

  @Post("documents")
  async upload(@Body() body: unknown) {
    const parsed = UploadBody.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues.map((i) => i.message));
    try {
      const result = await this.assistant.ingestFile(parsed.data.filename, Buffer.from(parsed.data.contentBase64, "base64"));
      this.assistant.save();
      return result;
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }
  }

  @Delete("documents/:docId")
  async remove(@Param("docId") docId: string) {
    if (!(await this.assistant.removeDocument(docId))) throw new NotFoundException(`No document ${docId}`);
    this.assistant.save();
    return { removed: docId };
  }

  @Post("chat")
  async chat(@Body() body: unknown) {
    const parsed = ChatBody.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`));
    const sessionId = parsed.data.sessionId ?? randomUUID();
    const result = await this.assistant.ask(parsed.data.message, this.sessions.get(sessionId));
    this.sessions.append(sessionId, { role: "user", content: parsed.data.message }, { role: "assistant", content: result.answer });
    return { sessionId, ...result };
  }

  /** Server-sent events: query → sources → token* → done. */
  @Sse("chat/stream")
  stream(@Query("q") q?: string, @Query("sessionId") sessionId?: string): Observable<MessageEvent> {
    const parsed = ChatBody.safeParse({ message: q ?? "", sessionId });
    return new Observable<MessageEvent>((sub) => {
      if (!parsed.success) {
        sub.next({ type: "error", data: { message: "invalid question or sessionId" } });
        sub.complete();
        return;
      }
      const id = parsed.data.sessionId ?? randomUUID();
      let cancelled = false;
      (async () => {
        try {
          sub.next({ type: "session", data: { sessionId: id } });
          for await (const e of this.assistant.chat(parsed.data.message, this.sessions.get(id))) {
            if (cancelled) return;
            sub.next({ type: e.type, data: e });
            if (e.type === "done") this.sessions.append(id, { role: "user", content: parsed.data.message }, { role: "assistant", content: e.answer });
          }
          sub.complete();
        } catch (err) {
          sub.next({ type: "error", data: { message: (err as Error).message } });
          sub.complete();
        }
      })();
      return () => {
        cancelled = true;
      };
    });
  }
}

@Module({
  controllers: [AssistantController],
  providers: [{ provide: ASSISTANT, useFactory: () => KnowledgeAssistant.create() }],
})
export class AppModule {}
