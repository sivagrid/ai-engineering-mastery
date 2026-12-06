import { z } from "zod";
import { ToolRegistry } from "./registry.js";

/** Fake observability/deploy data so the demo is deterministic. Replace with real API clients. */
const METRICS: Record<string, { errorRatePct: number; p95Ms: number }> = {
  checkout: { errorRatePct: 4.2, p95Ms: 1800 },
  payments: { errorRatePct: 0.3, p95Ms: 250 },
  search: { errorRatePct: 0.1, p95Ms: 120 },
};
const DEPLOYS: Record<string, { version: string; at: string; author: string }[]> = {
  checkout: [{ version: "v2025.12.06-3", at: "2025-12-06T09:12:00Z", author: "ci-bot" }],
  payments: [],
};
const RUNBOOK = [
  "Rollback: run the pipeline rollback job with the previous build number; it takes about four minutes.",
  "Canary: abort automatically if error rate exceeds 1% or p95 latency rises 20%.",
  "Incidents: SEV1/SEV2 page on-call; post updates every 30 minutes.",
];

export function createIncidentTools(posted: string[] = []): ToolRegistry {
  return new ToolRegistry()
    .register({
      name: "get_metrics",
      description: "Get current error rate (%) and p95 latency (ms) for a service.",
      schema: z.object({ service: z.string().min(2) }),
      execute: async ({ service }) => METRICS[service] ?? { error: `unknown service ${service}` },
    })
    .register({
      name: "get_recent_deploys",
      description: "List deploys of a service within the last N hours.",
      schema: z.object({ service: z.string(), hours: z.number().int().min(1).max(72).default(6) }),
      execute: async ({ service }) => DEPLOYS[service] ?? [],
    })
    .register({
      name: "search_runbook",
      description: "Search the operations runbook for procedures.",
      schema: z.object({ query: z.string().min(3) }),
      execute: async ({ query }) => {
        const q = query.toLowerCase().split(/\s+/);
        return RUNBOOK.filter((line) => q.some((w) => line.toLowerCase().includes(w))).join("\n") || "No runbook entries found.";
      },
    })
    .register({
      name: "post_incident_note",
      description: "Post a note to the incident channel.",
      schema: z.object({ service: z.string(), text: z.string().min(10).max(500) }),
      sideEffects: true,
      execute: async ({ service, text }) => {
        posted.push(`[${service}] ${text}`);
        return { posted: true, channel: `#inc-${service}` };
      },
    });
}
