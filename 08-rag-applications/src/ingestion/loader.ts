import fs from "node:fs";
import path from "node:path";
import type { SourceDocument } from "./chunking.js";

/** Parse a minimal YAML frontmatter block (key: value lines). */
export function parseFrontmatter(raw: string): { meta: Record<string, string>; body: string } {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { meta: {}, body: raw };
  const meta: Record<string, string> = {};
  for (const line of m[1]!.split(/\r?\n/)) {
    const kv = line.match(/^([\w-]+):\s*(.*)$/);
    if (kv) meta[kv[1]!] = kv[2]!.replace(/^["']|["']$/g, "");
  }
  return { meta, body: raw.slice(m[0].length) };
}

/** Load .md/.txt files from a directory. PDFs: see the capstone (C1) which adds a PDF parser. */
export function loadDirectory(dir: string): SourceDocument[] {
  if (!fs.existsSync(dir)) throw new Error(`Documents directory not found: ${dir}`);
  const docs = fs
    .readdirSync(dir)
    .filter((f) => /\.(md|txt)$/i.test(f))
    .sort()
    .map((file) => {
      const { meta, body } = parseFrontmatter(fs.readFileSync(path.join(dir, file), "utf8"));
      const id = file.replace(/\.(md|txt)$/i, "");
      const title = meta.title ?? body.match(/^#\s+(.+)$/m)?.[1] ?? id;
      return { id, title, text: body, metadata: { ...meta, source: file } };
    });
  if (!docs.length) throw new Error(`No .md or .txt documents in ${dir}`);
  return docs;
}
