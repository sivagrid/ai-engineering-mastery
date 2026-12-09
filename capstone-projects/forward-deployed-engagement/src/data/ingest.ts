import fs from "node:fs";
import path from "node:path";
import { parseCsvRecords } from "./csv.js";
import { redact } from "./pii.js";

export interface Chunk {
  id: string; // "<docId>#<section-slug>"
  docId: string;
  title: string;
  section: string;
  text: string;
  allowedGroups: string[];
  kind: "policy" | "ticket";
}

export interface IngestionReport {
  policiesRead: number;
  policiesSuperseded: { docId: string; supersededBy: string; topic: string }[];
  policiesWithoutGroups: string[];
  ticketsRead: number;
  ticketsIndexed: number;
  duplicatesRemoved: number;
  skipped: { row: number | string; reason: string }[];
  datesNormalised: number;
  redactions: Record<string, number>;
  chunks: number;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Minimal front matter: `key: value` and `key: [a, b]` lines between --- fences. */
export function parseFrontMatter(md: string): { meta: Record<string, string | string[]>; body: string } {
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(md.replace(/\r\n?/g, "\n"));
  if (!m) return { meta: {}, body: md };
  const meta: Record<string, string | string[]> = {};
  for (const line of m[1]!.split("\n")) {
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (!kv) continue;
    const value = kv[2]!.trim();
    meta[kv[1]!] = value.startsWith("[") && value.endsWith("]") ? value.slice(1, -1).split(",").map((v) => v.trim()).filter(Boolean) : value;
  }
  return { meta, body: md.replace(/\r\n?/g, "\n").slice(m[0].length) };
}

/** Normalise the date formats seen in the export. Returns null when unparseable. DD/MM/YYYY per the customer's locale. */
export function normaliseDate(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (dmy) return `${dmy[3]}-${dmy[2]!.padStart(2, "0")}-${dmy[1]!.padStart(2, "0")}`;
  const months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  const named = /^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/.exec(s);
  if (named) {
    const mi = months.indexOf(named[1]!.toLowerCase());
    if (mi >= 0) return `${named[3]}-${String(mi + 1).padStart(2, "0")}-${named[2]!.padStart(2, "0")}`;
  }
  return null;
}

function addCounts(into: Record<string, number>, from: Record<string, number>) {
  for (const [k, v] of Object.entries(from)) into[k] = (into[k] ?? 0) + v;
}

/**
 * Load policies (Markdown with front matter, split by "## " sections) and the ticket export (messy CSV).
 * - Policies sharing a `topic` are de-conflicted: the newest `updated` wins, older ones are reported as superseded.
 * - Policies without `groups` are excluded (default deny).
 * - Tickets: blank/malformed rows skipped, duplicates removed by ticket_id, dates normalised, PII redacted BEFORE indexing.
 */
export function ingest(dataDir: string): { chunks: Chunk[]; report: IngestionReport } {
  const report: IngestionReport = { policiesRead: 0, policiesSuperseded: [], policiesWithoutGroups: [], ticketsRead: 0, ticketsIndexed: 0, duplicatesRemoved: 0, skipped: [], datesNormalised: 0, redactions: {}, chunks: 0 };
  const chunks: Chunk[] = [];

  // --- policies
  const policyDir = path.join(dataDir, "policies");
  const docs = fs.readdirSync(policyDir).filter((f) => f.endsWith(".md")).sort().map((f) => {
    report.policiesRead++;
    const { meta, body } = parseFrontMatter(fs.readFileSync(path.join(policyDir, f), "utf8"));
    const str = (k: string) => (typeof meta[k] === "string" ? (meta[k] as string) : "");
    const groups = Array.isArray(meta.groups) ? meta.groups : [];
    return { id: str("id") || path.basename(f, ".md"), title: str("title") || f, topic: str("topic"), updated: str("updated"), groups, body };
  });

  const newestByTopic = new Map<string, (typeof docs)[number]>();
  for (const d of docs) {
    if (!d.topic) continue;
    const cur = newestByTopic.get(d.topic);
    if (!cur || d.updated > cur.updated) newestByTopic.set(d.topic, d);
  }

  for (const d of docs) {
    const newest = d.topic ? newestByTopic.get(d.topic) : undefined;
    if (newest && newest.id !== d.id) { report.policiesSuperseded.push({ docId: d.id, supersededBy: newest.id, topic: d.topic }); continue; }
    if (!d.groups.length) { report.policiesWithoutGroups.push(d.id); continue; }
    for (const part of d.body.split(/^## /m).slice(1)) {
      const [heading = "", ...rest] = part.split("\n");
      const text = rest.join(" ").replace(/\s+/g, " ").trim();
      if (!text) continue;
      chunks.push({ id: `${d.id}#${slug(heading)}`, docId: d.id, title: d.title, section: heading.trim(), text, allowedGroups: d.groups, kind: "policy" });
    }
  }

  // --- tickets
  const csvPath = path.join(dataDir, "tickets.csv");
  if (fs.existsSync(csvPath)) {
    const { records, malformed } = parseCsvRecords(fs.readFileSync(csvPath, "utf8"));
    for (const row of malformed) report.skipped.push({ row, reason: "column count mismatch" });
    const seen = new Set<string>();
    for (const r of records) {
      report.ticketsRead++;
      const id = r.ticket_id ?? "";
      if (!id || !r.body || !r.resolution) { report.skipped.push({ row: id || "(no id)", reason: "missing id, body or resolution" }); continue; }
      if (seen.has(id)) { report.duplicatesRemoved++; continue; }
      seen.add(id);
      const date = normaliseDate(r.created ?? "");
      if (date && date !== r.created) report.datesNormalised++;
      const region = (r.region ?? "").toLowerCase();
      if (!region) { report.skipped.push({ row: id, reason: "missing region (cannot assign permissions)" }); continue; }
      const body = redact(r.body);
      const resolution = redact(r.resolution);
      addCounts(report.redactions, body.counts);
      addCounts(report.redactions, resolution.counts);
      if (r.customer_email) addCounts(report.redactions, { EMAIL: 1 }); // the column itself is dropped, never indexed
      chunks.push({
        id: `ticket-${id}#resolution`,
        docId: `ticket-${id}`,
        title: `Resolved ticket ${id}: ${r.subject ?? ""}`.trim(),
        section: date ?? "unknown date",
        text: `${body.text} Resolution: ${resolution.text}`,
        allowedGroups: [`support-${region}`],
        kind: "ticket",
      });
      report.ticketsIndexed++;
    }
  }

  report.chunks = chunks.length;
  return { chunks, report };
}

export function ingestionReportText(r: IngestionReport): string {
  return [
    `Policies read: ${r.policiesRead}; superseded: ${r.policiesSuperseded.map((s) => `${s.docId} -> ${s.supersededBy} (${s.topic})`).join(", ") || "none"}`,
    `Policies excluded for missing groups (default deny): ${r.policiesWithoutGroups.join(", ") || "none"}`,
    `Tickets read: ${r.ticketsRead}; indexed: ${r.ticketsIndexed}; duplicates removed: ${r.duplicatesRemoved}; dates normalised: ${r.datesNormalised}`,
    `Skipped: ${r.skipped.map((s) => `${s.row} (${s.reason})`).join(", ") || "none"}`,
    `Redactions: ${Object.entries(r.redactions).map(([k, v]) => `${k}=${v}`).join(", ") || "none"}`,
    `Chunks indexed: ${r.chunks}`,
  ].join("\n");
}
