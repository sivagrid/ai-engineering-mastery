import fs from "node:fs";
import path from "node:path";
import { PDFParse } from "pdf-parse";
import { chunkDocument, type Chunk, type ChunkOptions, type SourceDocument } from "./chunking.js";

export type SupportedType = "md" | "txt" | "pdf";
export const SUPPORTED = /\.(md|markdown|txt|pdf)$/i;

export function parseFrontmatter(raw: string): { meta: Record<string, string>; body: string } {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { meta: {}, body: raw };
  const meta: Record<string, string> = {};
  for (const line of m[1]!.split(/\r?\n/)) {
    const kv = line.match(/^([\w-]+):\s*(.*)$/);
    if (kv) meta[kv[1]!] = kv[2]!.trim();
  }
  return { meta, body: raw.slice(m[0].length) };
}

export const docIdFor = (filename: string) =>
  path.basename(filename).replace(SUPPORTED, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "document";

/** Markdown/text → structure-aware chunks with heading paths. */
export function chunkText(filename: string, raw: string, opts: ChunkOptions): Chunk[] {
  const { meta, body } = parseFrontmatter(raw);
  const id = docIdFor(filename);
  const title = meta.title ?? body.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? path.basename(filename);
  const doc: SourceDocument = { id, title, text: body, metadata: { ...meta, source: path.basename(filename) } };
  return chunkDocument(doc, "markdown", opts).map((c) => ({ ...c, source: path.basename(filename) }));
}

/** PDF → per-page text → chunks that remember their page (for page-level citations). */
export async function chunkPdf(filename: string, data: Uint8Array, opts: ChunkOptions): Promise<Chunk[]> {
  const parser = new PDFParse({ data });
  try {
    const result = await parser.getText();
    const id = docIdFor(filename);
    const firstLine = result.pages[0]?.text.split(/\r?\n/).find((l) => l.trim().length > 3)?.trim();
    const title = firstLine?.slice(0, 120) ?? path.basename(filename);
    const chunks: Chunk[] = [];
    for (const p of result.pages) {
      // Join lines wrapped inside a paragraph; keep blank-line paragraph breaks.
      const text = p.text.replace(/[ \t]+\n/g, "\n").replace(/\n{2,}/g, "\u0000").replace(/\n/g, " ").replace(/\u0000/g, "\n\n").trim();
      if (!text) continue;
      const doc: SourceDocument = { id, title, text, metadata: { source: path.basename(filename) } };
      for (const c of chunkDocument(doc, "recursive", opts)) {
        chunks.push({ ...c, id: `${id}#p${p.num}-${c.index}`, section: `${title} › page ${p.num}`, page: p.num, source: path.basename(filename), index: chunks.length });
      }
    }
    if (!chunks.length) throw new Error(`${filename}: no extractable text (scanned PDF? OCR is out of scope)`);
    return chunks;
  } finally {
    await parser.destroy();
  }
}

export async function chunkFile(filename: string, content: Uint8Array, opts: ChunkOptions): Promise<Chunk[]> {
  if (!SUPPORTED.test(filename)) throw new Error(`Unsupported file type: ${filename} (supported: .md, .txt, .pdf)`);
  if (/\.pdf$/i.test(filename)) return chunkPdf(filename, content, opts);
  return chunkText(filename, Buffer.from(content).toString("utf8"), opts);
}

export async function chunkDirectory(dir: string, opts: ChunkOptions): Promise<Chunk[]> {
  if (!fs.existsSync(dir)) throw new Error(`Documents directory not found: ${dir}`);
  const files = fs.readdirSync(dir).filter((f) => SUPPORTED.test(f)).sort();
  const all: Chunk[] = [];
  for (const f of files) all.push(...(await chunkFile(f, fs.readFileSync(path.join(dir, f)), opts)));
  return all;
}
