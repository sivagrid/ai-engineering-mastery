import fs from "node:fs";
import path from "node:path";
import { MemorySaver } from "@langchain/langgraph";
import type { RunnableConfig } from "@langchain/core/runnables";
import type { Checkpoint, CheckpointMetadata, PendingWrite } from "@langchain/langgraph-checkpoint";

/**
 * Durable checkpointer for local development: MemorySaver semantics + a JSON file snapshot after every write,
 * so a paused (interrupted) graph survives a process restart.
 *
 * Why not SQLite/Postgres here? The official @langchain/langgraph-checkpoint-sqlite and -postgres savers are the
 * production choices; sqlite needs the native better-sqlite3 module. This file-based saver keeps the project
 * dependency-free and teaches what a checkpointer stores. Not for concurrent multi-process use.
 */
export class FileCheckpointSaver extends MemorySaver {
  constructor(private readonly file: string) {
    super();
    if (fs.existsSync(file)) {
      const data = JSON.parse(fs.readFileSync(file, "utf8"), reviveBytes);
      this.storage = data.storage ?? {};
      this.writes = data.writes ?? {};
    }
  }

  private flush(): void {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ storage: this.storage, writes: this.writes }, replaceBytes));
    fs.renameSync(tmp, this.file); // atomic replace: never leave a half-written checkpoint file
  }

  override async put(config: RunnableConfig, checkpoint: Checkpoint, metadata: CheckpointMetadata): Promise<RunnableConfig> {
    const result = await super.put(config, checkpoint, metadata);
    this.flush();
    return result;
  }

  override async putWrites(config: RunnableConfig, writes: PendingWrite[], taskId: string, taskPath?: string): Promise<void> {
    await super.putWrites(config, writes, taskId, taskPath);
    this.flush();
  }
}

function replaceBytes(_key: string, value: unknown) {
  return value instanceof Uint8Array ? { __bytes: Buffer.from(value).toString("base64") } : value;
}
function reviveBytes(_key: string, value: unknown) {
  return value && typeof value === "object" && "__bytes" in value ? new Uint8Array(Buffer.from((value as { __bytes: string }).__bytes, "base64")) : value;
}
