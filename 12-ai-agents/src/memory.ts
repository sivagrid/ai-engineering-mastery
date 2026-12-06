import fs from "node:fs";
import path from "node:path";
import type { AgentMessage } from "./types.js";

/**
 * Short-term memory: keep the first user message (the task) and the most recent messages.
 * Tool results are trimmed in place rather than dropped, so tool_use/tool_result pairs stay consistent.
 */
export function windowMessages(messages: AgentMessage[], maxMessages: number, maxToolChars = 1500): AgentMessage[] {
  const trimmed = messages.map((m, i) =>
    m.role === "tool" && i < messages.length - 6 && m.content.length > maxToolChars ? { ...m, content: m.content.slice(0, maxToolChars) + "…[trimmed]" } : m,
  );
  if (trimmed.length <= maxMessages) return trimmed;
  let start = trimmed.length - (maxMessages - 1);
  // never start on a tool result whose assistant tool call was cut off
  while (start < trimmed.length && trimmed[start]!.role === "tool") start++;
  return [trimmed[0]!, ...trimmed.slice(start)];
}

/** Long-term memory: durable notes keyed by topic, persisted as JSON. */
export class NoteStore {
  private notes: { topic: string; text: string; at: string }[] = [];
  constructor(private readonly file?: string) {
    if (file && fs.existsSync(file)) this.notes = JSON.parse(fs.readFileSync(file, "utf8"));
  }
  add(topic: string, text: string) {
    this.notes.push({ topic, text, at: new Date().toISOString() });
    if (this.file) {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify(this.notes, null, 2));
    }
  }
  recall(query: string, k = 3): string[] {
    const q = new Set(query.toLowerCase().match(/[a-z0-9]+/g) ?? []);
    return this.notes
      .map((n) => ({ n, score: (n.topic + " " + n.text).toLowerCase().match(/[a-z0-9]+/g)?.filter((w) => q.has(w)).length ?? 0 }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, k)
      .map((x) => `${x.n.topic}: ${x.n.text}`);
  }
}
