/**
 * Chunking strategies. Sizes are measured in words (≈ 0.75 tokens each) to stay dependency-free;
 * swap `countUnits` for a real tokenizer count in production.
 */
export interface SourceDocument {
  id: string; // e.g. "deployment-guide"
  title: string;
  text: string; // markdown body without frontmatter
  metadata: Record<string, string>;
}

export interface Chunk {
  id: string; // `${docId}#${index}`
  docId: string;
  title: string;
  /** Heading breadcrumb, e.g. "Deployment Guide > Rolling back" */
  section: string;
  text: string;
  index: number;
  /** 1-based page number for PDF sources (enables page-level citations). */
  page?: number;
  source?: string;
}

export interface ChunkOptions {
  size: number; // target max words per chunk
  overlap: number; // words repeated between consecutive fixed chunks
}

export type ChunkStrategy = "fixed" | "recursive" | "markdown";

const words = (s: string) => s.split(/\s+/).filter(Boolean);
export const countUnits = (s: string) => words(s).length;

/** 1. Fixed-size windows with overlap: simple, structure-blind, can cut mid-sentence. */
export function fixedChunks(doc: SourceDocument, { size, overlap }: ChunkOptions): Chunk[] {
  if (overlap >= size) throw new Error("overlap must be smaller than size");
  const w = words(doc.text.replace(/^#+\s.*$/gm, ""));
  const out: Chunk[] = [];
  for (let start = 0, i = 0; start < w.length; start += size - overlap, i++) {
    out.push(makeChunk(doc, i, doc.title, w.slice(start, start + size).join(" ")));
    if (start + size >= w.length) break;
  }
  return out;
}

/** 2. Recursive: split by paragraphs, then sentences, then words, merging pieces up to `size`. */
export function recursiveChunks(doc: SourceDocument, { size }: ChunkOptions): Chunk[] {
  const pieces = recursiveSplit(doc.text.replace(/^#+\s.*$/gm, ""), size, ["\n\n", /(?<=[.!?])\s+/, " "]);
  return mergePieces(pieces, size).map((text, i) => makeChunk(doc, i, doc.title, text));
}

function recursiveSplit(text: string, size: number, seps: (string | RegExp)[]): string[] {
  if (countUnits(text) <= size || !seps.length) return [text.trim()].filter(Boolean);
  const [sep, ...rest] = seps;
  return text.split(sep!).flatMap((part) => recursiveSplit(part, size, rest));
}

function mergePieces(pieces: string[], size: number): string[] {
  const out: string[] = [];
  let current = "";
  for (const p of pieces) {
    if (current && countUnits(current) + countUnits(p) > size) {
      out.push(current.trim());
      current = "";
    }
    current += (current ? " " : "") + p;
  }
  if (current.trim()) out.push(current.trim());
  return out;
}

/**
 * 3. Markdown / structure-aware: one chunk per section (split further if too long), carrying the heading path.
 * Usually the best default for documentation: chunks align with topics and citations can name the section.
 */
export function markdownChunks(doc: SourceDocument, opts: ChunkOptions): Chunk[] {
  const out: Chunk[] = [];
  const path: string[] = [];
  let buffer: string[] = [];
  const flush = () => {
    const body = buffer.join("\n").trim();
    buffer = [];
    if (!body) return;
    const section = [doc.title, ...path.slice(1)].filter((v, i, a) => a.indexOf(v) === i).join(" > ");
    for (const piece of countUnits(body) > opts.size ? mergePieces(recursiveSplit(body, opts.size, [/(?<=[.!?])\s+/, " "]), opts.size) : [body]) {
      out.push(makeChunk(doc, out.length, section, piece));
    }
  };
  for (const line of doc.text.split(/\r?\n/)) {
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      flush();
      path.length = h[1]!.length - 1;
      path[h[1]!.length - 1] = h[2]!.trim();
    } else buffer.push(line);
  }
  flush();
  return out;
}

function makeChunk(doc: SourceDocument, index: number, section: string, text: string): Chunk {
  return { id: `${doc.id}#${index}`, docId: doc.id, title: doc.title, section, text: text.trim(), index };
}

export function chunkDocument(doc: SourceDocument, strategy: ChunkStrategy, opts: ChunkOptions): Chunk[] {
  switch (strategy) {
    case "fixed":
      return fixedChunks(doc, opts);
    case "recursive":
      return recursiveChunks(doc, opts);
    case "markdown":
      return markdownChunks(doc, opts);
  }
}

/** Text that gets embedded: prepend title/section so a chunk is understandable on its own ("contextual chunk"). */
export const embeddingText = (c: Chunk) => `${c.section}\n${c.text}`;
