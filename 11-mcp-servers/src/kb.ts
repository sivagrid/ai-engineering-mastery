import fs from "node:fs";
import path from "node:path";

export interface KbDocument {
  id: string;
  title: string;
  owner: string;
  body: string;
}

export interface SearchHit {
  id: string;
  title: string;
  score: number;
  snippet: string;
}

export interface Ticket {
  id: string;
  title: string;
  severity: "low" | "medium" | "high";
  description: string;
  createdAt: string;
}

const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,80}$/;
const STOP = new Set("a an the and or of to in on for is are be it how what when does do can i we my our with".split(" "));
const tokenize = (s: string): string[] => (s.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => !STOP.has(w));

/** Read-only document store + an in-memory ticket store (to demonstrate a tool with side effects). */
export class KnowledgeBase {
  private readonly docs = new Map<string, KbDocument>();
  readonly tickets: Ticket[] = [];

  constructor(dir: string) {
    if (!fs.existsSync(dir)) throw new Error(`KB_DIR not found: ${dir}`);
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".md")).sort()) {
      const raw = fs.readFileSync(path.join(dir, file), "utf8");
      const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
      const meta = Object.fromEntries((fm?.[1] ?? "").split(/\r?\n/).map((l) => l.split(/:\s*/, 2)).filter((kv) => kv.length === 2));
      const id = file.replace(/\.md$/, "");
      this.docs.set(id, { id, title: meta.title ?? id, owner: meta.owner ?? "unknown", body: fm ? raw.slice(fm[0].length) : raw });
    }
  }

  list(): KbDocument[] {
    return [...this.docs.values()];
  }

  /** IDs are validated so a malicious client can't use them for path traversal or injection. */
  get(id: string): KbDocument | undefined {
    if (!SAFE_ID.test(id)) throw new Error(`Invalid document id "${id}"`);
    return this.docs.get(id);
  }

  search(query: string, limit = 3): SearchHit[] {
    const q = new Set(tokenize(query));
    if (!q.size) return [];
    return this.list()
      .map((d) => {
        const words = tokenize(`${d.title} ${d.body}`);
        const hits = words.filter((w) => q.has(w)).length;
        const coverage = [...q].filter((t) => words.includes(t)).length / q.size;
        const sentences = d.body.replace(/^#+.*$/gm, "").split(/(?<=[.!?])\s+/);
        const overlap = (s: string) => tokenize(s).filter((w) => q.has(w)).length;
        const best = sentences.reduce((a, b) => (overlap(b) > overlap(a) ? b : a), sentences[0] ?? "");
        return { id: d.id, title: d.title, score: Number((coverage + hits / (words.length + 1)).toFixed(4)), snippet: best.trim().slice(0, 240) };
      })
      .filter((h) => h.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  createTicket(input: Omit<Ticket, "id" | "createdAt">): Ticket {
    const ticket = { ...input, id: `TCK-${String(this.tickets.length + 1).padStart(4, "0")}`, createdAt: new Date().toISOString() };
    this.tickets.push(ticket);
    return ticket;
  }
}
