import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";

export const DocumentSchema = z.object({ id: z.string(), title: z.string(), body: z.string(), tags: z.array(z.string()).default([]) });
export type SearchDocument = z.infer<typeof DocumentSchema>;

export const CORPUS = Symbol("CORPUS");

export function loadCorpus(path = process.env.CORPUS_PATH ?? fileURLToPath(new URL("../../data/docs.json", import.meta.url))): SearchDocument[] {
  const raw: unknown = JSON.parse(fs.readFileSync(path, "utf8"));
  const parsed = z.array(DocumentSchema).safeParse(raw);
  if (!parsed.success) throw new Error(`Invalid corpus at ${path}: ${parsed.error.issues[0]?.message}`);
  const ids = new Set<string>();
  for (const d of parsed.data) {
    if (ids.has(d.id)) throw new Error(`Duplicate document id ${d.id}`);
    ids.add(d.id);
  }
  return parsed.data;
}
