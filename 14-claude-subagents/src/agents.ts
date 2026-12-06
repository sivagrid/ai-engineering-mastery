import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";

/**
 * Subagent definitions (verified 2026-12-06, https://code.claude.com/docs/en/sub-agents):
 *   Markdown + YAML frontmatter; required: name, description; the body is the system prompt.
 *   Locations by priority: managed > --agents CLI JSON > .claude/agents/ > ~/.claude/agents/ > plugin agents/.
 *   --agents JSON: { "<name>": { "description", "prompt", ...frontmatter fields except color/experimental } }
 */
export interface AgentDef {
  file: string;
  name: string;
  description: string;
  prompt: string;
  fields: Record<string, unknown>;
}

const MODELS = new Set(["sonnet", "opus", "haiku", "fable", "inherit"]);
const PERMISSION_MODES = new Set(["default", "acceptEdits", "auto", "dontAsk", "bypassPermissions", "plan", "manual"]);
const READ_ONLY_TOOLS = new Set(["Read", "Grep", "Glob"]);
const WRITE_TOOLS = new Set(["Write", "Edit", "NotebookEdit"]);

export function parseAgent(file: string): AgentDef {
  const text = fs.readFileSync(file, "utf8");
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) throw new Error(`${file}: missing YAML frontmatter`);
  const fields = (YAML.parse(m[1]!) ?? {}) as Record<string, unknown>;
  return { file, name: String(fields.name ?? ""), description: String(fields.description ?? ""), prompt: text.slice(m[0].length).trim(), fields };
}

export function loadAgents(dir: string): AgentDef[] {
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .sort()
    .map((f) => parseAgent(path.join(dir, f)));
}

export function tools(agent: AgentDef): string[] {
  const t = agent.fields.tools;
  if (t === undefined) return []; // inherits all tools
  return (Array.isArray(t) ? t : String(t).split(",")).map((x) => String(x).trim()).filter(Boolean);
}

export function validateAgents(agents: AgentDef[]): string[] {
  const errors: string[] = [];
  const names = new Set<string>();
  for (const a of agents) {
    const where = path.basename(a.file);
    if (!a.name) errors.push(`${where}: name is required`);
    if (a.name.includes(":") || a.name.startsWith("-")) errors.push(`${where}: invalid name "${a.name}"`);
    if (names.has(a.name)) errors.push(`${where}: duplicate name "${a.name}"`);
    names.add(a.name);
    if (a.description.length < 30) errors.push(`${where}: description too short — it decides when Claude delegates`);
    if (!a.prompt) errors.push(`${where}: empty system prompt (body)`);
    const model = a.fields.model;
    if (model !== undefined && !MODELS.has(String(model)) && !/^claude-/.test(String(model))) errors.push(`${where}: invalid model "${model}"`);
    const mode = a.fields.permissionMode;
    if (mode !== undefined && !PERMISSION_MODES.has(String(mode))) errors.push(`${where}: invalid permissionMode "${mode}"`);
    // Policy checks (team conventions, not Claude Code rules):
    const t = tools(a);
    if (/review|audit/i.test(a.name) && t.some((x) => WRITE_TOOLS.has(x))) errors.push(`${where}: reviewer/auditor agents must be read-only (found write tools)`);
    if (mode === "bypassPermissions") errors.push(`${where}: bypassPermissions is not allowed in shared agents`);
  }
  return errors;
}

/** Convert agent files to the JSON accepted by `claude --agents '<json>'` (session-scoped agents). */
export function toCliAgentsJson(agents: AgentDef[]): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {};
  for (const a of agents) {
    const { name: _n, description: _d, color: _c, experimental: _e, tools: _t, ...rest } = a.fields;
    const t = tools(a);
    out[a.name] = { description: a.description, prompt: a.prompt, ...(t.length ? { tools: t } : {}), ...rest };
  }
  return out;
}

export function isReadOnly(agent: AgentDef): boolean {
  const t = tools(agent);
  return t.length > 0 && t.every((x) => READ_ONLY_TOOLS.has(x));
}

/**
 * Parallel review recipe: run several read-only reviewers headlessly on the same diff, each in its own
 * process/context, then merge findings. Returns the commands (use --dry-run to print them).
 */
export function parallelReviewCommands(agents: AgentDef[], names: string[], base = "main"): string[] {
  const selected = agents.filter((a) => names.includes(a.name));
  const json = JSON.stringify(toCliAgentsJson(selected));
  return selected.map(
    (a) =>
      `git diff ${base}...HEAD | claude -p "Use the ${a.name} subagent to review the diff on stdin. Output JSON findings." ` +
      `--agents '${json}' --output-format json --max-turns 8 --allowedTools "Read" "Grep" "Glob" > review-${a.name}.json`,
  );
}
