import type { Engagement } from "../config.js";
import type { IngestionReport } from "../data/ingest.js";
import { formatThreshold, formatValue, type AcceptanceResult } from "../evals/acceptance.js";
import { modelIdFor, type FitResult } from "../platform/feature-fit.js";

const icon = (s: "pass" | "fail" | "pending") => (s === "pass" ? "PASS" : s === "fail" ? "**FAIL**" : "pending");

/** The acceptance report the sponsor sees: criteria vs. thresholds, categories, failures with diagnoses. */
export function acceptanceMarkdown(r: AcceptanceResult, date: string): string {
  const failures = r.items.filter((i) => !i.pass);
  return [
    "# Acceptance Report: Support Copilot",
    "",
    `Run: ${date} · Model: ${r.llm} · Golden set: ${r.items.length} questions`,
    "",
    `**Offline criteria: ${r.allOfflinePass ? "all met" : "NOT met"}.** Business criteria are measured in the pilot.`,
    "",
    "| # | Metric | Threshold | Actual | Status | Owner |",
    "|---|---|---|---|---|---|",
    ...r.criteria.map((c) => `| ${c.criterion.id} | ${c.criterion.metric} | ${formatThreshold(c.criterion)} | ${formatValue(c.criterion.metric, c.actual)} | ${icon(c.status)} | ${c.criterion.owner} |`),
    "",
    `Dev vs. holdout (holdout questions were never used for tuning): ${r.bySplit.map((s) => `${s.split} ${s.passed}/${s.total}`).join(", ")}.`,
    "A large gap between the two means the system is overfit to the dev questions.",
    "",
    "## By category",
    "",
    "| Category | Passed | Total |",
    "|---|---|---|",
    ...r.byCategory.map((c) => `| ${c.category} | ${c.passed} | ${c.total} |`),
    "",
    "## Failures",
    "",
    ...(failures.length
      ? failures.map((f) => `- **${f.item.id}** (${f.item.category}) "${f.item.question}": ${f.diagnosis ?? "failed"}. Answer: ${f.answer.answer}`)
      : ["None in this run. Add harder questions from pilot feedback to keep the set honest."]),
    "",
  ].join("\n");
}

/** Handoff runbook generated from the engagement config and latest results, so the document matches the system. */
export function runbookMarkdown(e: Engagement, fit: FitResult[], acceptance: AcceptanceResult, ingestion: IngestionReport, model: string): string {
  const primary = fit.find((f) => f.platform === e.brief.constraints.platform);
  return [
    "# Handoff Runbook: Support Copilot",
    "",
    `Customer: ${e.brief.customer} · Sponsor: ${e.brief.sponsor}`,
    "",
    "## Ownership",
    "",
    "| Area | Owner |",
    "|---|---|",
    ...e.criteria.map((c) => `| ${c.metric} (${c.id}) | ${c.owner} |`),
    "| Content (policy documents) | Knowledge Management |",
    "",
    "## Platform",
    "",
    `- Target: ${e.brief.constraints.platform}; alternatives: ${e.brief.constraints.alternativePlatforms.join(", ") || "none"}`,
    `- Model ID on target: ${primary ? (modelIdFor(primary.platform, model) ?? "see platform docs") : "n/a"}`,
    `- Feature fit: ${fit.map((f) => `${f.platform} ${f.fits ? "fits" : `gaps: ${f.gaps.join(", ")}`}`).join("; ")}`,
    "",
    "## Operations",
    "",
    "| Task | How |",
    "|---|---|",
    "| Re-index after content changes | `npm run ingest` (prints the ingestion report; review superseded and excluded documents) |",
    "| Run acceptance evals | `npm run eval` (exit code 1 if an offline criterion fails; use as the CI gate) |",
    "| Change prompt, model or retrieval settings | Pull request + `npm run eval` must pass; SME reviews new failures |",
    "| Add a golden-set question | Append to `engagement/golden-set.json` with expected source or `abstain` |",
    "| Disable the copilot | Feature flag in the sidebar app (no deployment) |",
    "| Add a PII pattern | `src/data/pii.ts` + unit test; security team reviews |",
    "",
    "## Monitoring and alerts",
    "",
    "| Signal | Threshold | Action |",
    "|---|---|---|",
    "| Egress guard blocks | any | Treat as a security event: find the unredacted source and fix ingestion |",
    "| p95 latency | > 4000 ms | Check platform rate limits and retrieval size |",
    "| Thumbs-down rate | > 15% weekly | SME review; add failures to the golden set |",
    "| Abstention rate | sudden change | Check index freshness and permissions |",
    "",
    "## Latest state",
    "",
    `- Offline acceptance: ${acceptance.allOfflinePass ? "all criteria met" : "criteria NOT met"} (${acceptance.criteria.map((c) => `${c.criterion.id} ${c.status}`).join(", ")})`,
    `- Index: ${ingestion.chunks} chunks; ${ingestion.ticketsIndexed} tickets; redactions ${Object.entries(ingestion.redactions).map(([k, v]) => `${k}=${v}`).join(", ") || "none"}`,
    `- Content issues for the owner: ${ingestion.policiesSuperseded.map((s) => `${s.docId} superseded by ${s.supersededBy} (archive it)`).join("; ") || "none"}`,
    "",
    "## Known limitations",
    "",
    "- PII redaction is pattern-based: names are not detected. Add entity recognition before indexing free text more widely.",
    "- Retrieval is lexical (BM25); add embeddings (Book 06) if paraphrased questions fail in the pilot.",
    "- Business criterion (handle time) is measured only in the pilot.",
    "",
  ].join("\n");
}
