import type { Platform } from "../schemas.js";

export type Availability = "yes" | "beta" | "no" | "partial";
interface FeatureRow { label: string; availability: Record<Platform, Availability>; note?: string }

/** Verified 2026-12-09 (docs/references/claude-verified-facts.md). Re-check before promising a feature to a customer. */
export const FEATURE_TABLE_VERIFIED = "2026-12-09";

const all = (a: Availability): Record<Platform, Availability> => ({ "claude-api": a, "claude-platform-aws": a, bedrock: a, "google-cloud-anthropic": a, vertex: a, foundry: a });
const row = (label: string, a: Partial<Record<Platform, Availability>>, base: Availability = "no", note?: string): FeatureRow => ({ label, availability: { ...all(base), ...a }, ...(note ? { note } : {}) });
const firstPartyLike = { "claude-api": "yes", "claude-platform-aws": "yes", "google-cloud-anthropic": "yes" } as const;

export const FEATURES: Record<string, FeatureRow> = {
  messages: row("Messages API", {}, "yes"),
  streaming: row("Streaming", {}, "yes"),
  tool_use: row("Tool use", {}, "yes"),
  structured_outputs: row("Structured outputs", {}, "yes"),
  prompt_caching: row("Prompt caching", {}, "yes"),
  token_counting: row("Token counting", {}, "yes"),
  citations: row("Citations", {}, "yes"),
  pdf_input: row("PDF input", {}, "yes"),
  inference_geo: row("inference_geo data residency", firstPartyLike),
  message_batches: row("Message Batches", firstPartyLike),
  files_api: row("Files API", { ...firstPartyLike, foundry: "partial" }, "no", "Foundry: Anthropic-hosted deployments only"),
  web_search: row("Web search server tool", { ...firstPartyLike, vertex: "partial", foundry: "yes" }, "no", "Vertex: basic tool version only"),
  web_fetch: row("Web fetch server tool", { ...firstPartyLike, foundry: "yes" }),
  code_execution: row("Code execution server tool", { ...firstPartyLike, foundry: "partial" }, "no", "Foundry: Anthropic-hosted deployments only"),
  agent_skills: row("Agent Skills (Messages API)", { ...firstPartyLike, foundry: "partial" }, "no", "Foundry: Anthropic-hosted deployments only"),
  mcp_connector: row("MCP connector", { "claude-api": "beta", "claude-platform-aws": "beta", "google-cloud-anthropic": "beta", foundry: "beta" }),
  managed_agents: row("Managed Agents", { "claude-api": "beta", "claude-platform-aws": "beta", "google-cloud-anthropic": "beta" }),
  models_api: row("Models API", firstPartyLike),
};

export interface FitResult {
  platform: Platform;
  fits: boolean;
  supported: string[];
  caveats: { feature: string; availability: Availability; note?: string }[];
  gaps: string[];
  unknown: string[];
}

/** Which required features does the target platform support? "beta" and "partial" are caveats, not gaps. */
export function checkFit(required: string[], platform: Platform): FitResult {
  const result: FitResult = { platform, fits: true, supported: [], caveats: [], gaps: [], unknown: [] };
  for (const feature of required) {
    const f = FEATURES[feature];
    if (!f) { result.unknown.push(feature); continue; }
    const a = f.availability[platform];
    if (a === "yes") result.supported.push(feature);
    else if (a === "no") result.gaps.push(feature);
    else result.caveats.push({ feature, availability: a, ...(f.note ? { note: f.note } : {}) });
  }
  result.fits = result.gaps.length === 0 && result.unknown.length === 0;
  return result;
}

/** Model ID format differs by platform: Bedrock prefixes "anthropic."; Vertex/Foundry IDs come from their own docs. */
export function modelIdFor(platform: Platform, model: string): string | null {
  switch (platform) {
    case "claude-api":
    case "claude-platform-aws":
    case "google-cloud-anthropic":
      return model;
    case "bedrock":
      return model.startsWith("anthropic.") ? model : `anthropic.${model}`;
    default:
      return null;
  }
}

export function fitMarkdown(results: FitResult[], model: string): string {
  const lines = ["# Platform Feature Fit", "", `Feature table verified ${FEATURE_TABLE_VERIFIED}. Re-check official docs before committing to a customer.`, ""];
  for (const r of results) {
    lines.push(`## ${r.platform}: ${r.fits ? "fits" : "GAPS"}`, "");
    lines.push(`- Model ID: ${modelIdFor(r.platform, model) ?? "see the platform's documentation"}`);
    lines.push(`- Supported: ${r.supported.join(", ") || "none"}`);
    if (r.caveats.length) lines.push(`- Caveats: ${r.caveats.map((c) => `${c.feature} (${c.availability}${c.note ? `: ${c.note}` : ""})`).join(", ")}`);
    if (r.gaps.length) lines.push(`- **Gaps (redesign needed):** ${r.gaps.join(", ")}`);
    if (r.unknown.length) lines.push(`- Unknown features (not in table): ${r.unknown.join(", ")}`);
    lines.push("");
  }
  return lines.join("\n");
}
