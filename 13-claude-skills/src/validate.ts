import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";

/**
 * Offline validator for Claude Code extensions. Rules follow the official docs (verified 2026-12-06):
 *  - skills:  https://code.claude.com/docs/en/skills
 *  - agents:  https://code.claude.com/docs/en/sub-agents
 *  - hooks:   https://code.claude.com/docs/en/hooks
 *  - plugins: https://code.claude.com/docs/en/plugins-reference and plugins/marketplace-reference
 * It complements (does not replace) `claude plugin validate`.
 */
export interface Issue {
  level: "error" | "warning";
  file: string;
  message: string;
}

const SKILL_FIELDS = new Set(["name", "description", "when_to_use", "argument-hint", "arguments", "disable-model-invocation", "user-invocable", "allowed-tools", "disallowed-tools", "model", "effort", "context", "agent", "background", "hooks", "paths", "shell"]);
const AGENT_FIELDS = new Set(["name", "description", "tools", "disallowedTools", "model", "permissionMode", "maxTurns", "autoCompactWindow", "skills", "mcpServers", "hooks", "memory", "background", "omitClaudeMd", "effort", "isolation", "color", "initialPrompt", "experimental"]);
const MODELS = new Set(["sonnet", "opus", "haiku", "fable", "inherit"]);
const EFFORTS = new Set(["low", "medium", "high", "xhigh", "max"]);
const PERMISSION_MODES = new Set(["default", "acceptEdits", "auto", "dontAsk", "bypassPermissions", "plan", "manual"]);
const COLORS = new Set(["red", "blue", "green", "yellow", "purple", "orange", "pink", "cyan"]);
const HOOK_EVENTS = new Set(["Setup", "SessionStart", "UserPromptSubmit", "UserPromptExpansion", "PreSkillShellCommand", "PreToolUse", "PermissionRequest", "PermissionDenied", "PostToolUse", "PostToolUseFailure", "PostToolBatch", "Notification", "MessageDisplay", "SubagentStart", "SubagentStop", "TaskCreated", "TaskCompleted", "Stop", "StopFailure", "TeammateIdle", "InstructionsLoaded", "ConfigChange", "CwdChanged", "DirectoryAdded", "FileChanged", "WorktreeCreate", "WorktreeRemove", "PreCompact", "PostCompact", "PreModelSwitch", "PostModelSwitch", "Elicitation", "ElicitationResult", "SessionEnd"]);
const HANDLER_TYPES = new Set(["command", "http", "mcp_tool", "prompt", "agent"]);
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function parseFrontmatter(text: string): { data: Record<string, unknown> | null; body: string; error?: string } {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { data: null, body: text };
  try {
    const data = YAML.parse(m[1]!) ?? {};
    return { data: typeof data === "object" ? (data as Record<string, unknown>) : {}, body: text.slice(m[0].length) };
  } catch (e) {
    return { data: null, body: text, error: (e as Error).message };
  }
}

export function validateSkill(dir: string): Issue[] {
  const issues: Issue[] = [];
  const file = path.join(dir, "SKILL.md");
  const add = (level: Issue["level"], message: string) => issues.push({ level, file, message });
  if (!fs.existsSync(file)) return [{ level: "error", file, message: "missing SKILL.md" }];
  const text = fs.readFileSync(file, "utf8");
  const { data, body, error } = parseFrontmatter(text);
  if (error) add("error", `frontmatter YAML does not parse (Claude Code would load the skill with NO fields): ${error}`);
  const fm = data ?? {};
  const dirName = path.basename(dir);
  const name = (fm.name as string | undefined) ?? dirName;
  if (!KEBAB.test(name)) add("warning", `name "${name}" should be kebab-case (it becomes the /command)`);
  if (["synced", "anthropic-skills"].includes(name)) add("error", `"${name}" is a reserved skill name`);
  for (const key of Object.keys(fm)) if (!SKILL_FIELDS.has(key)) add("warning", `unknown frontmatter field "${key}" (ignored by Claude Code)`);
  const description = `${fm.description ?? ""} ${fm.when_to_use ?? ""}`.trim();
  if (!fm.description) add(fm["disable-model-invocation"] === true ? "warning" : "error", "missing description — Claude cannot decide when to use the skill");
  else if (description.length > 1536) add("warning", `description + when_to_use is ${description.length} chars; the listing truncates at 1536`);
  if (fm.description && String(fm.description).length < 40) add("warning", "description is very short; say what it does AND when to use it");
  if (fm.effort !== undefined && !EFFORTS.has(String(fm.effort))) add("error", `effort must be one of ${[...EFFORTS].join(", ")}`);
  if (fm.context !== undefined && fm.context !== "fork") add("error", `context only supports "fork"`);
  if (fm.agent !== undefined && fm.context !== "fork") add("warning", "agent is only used with context: fork");
  for (const flag of ["disable-model-invocation", "user-invocable", "background"]) {
    if (fm[flag] !== undefined && typeof fm[flag] !== "boolean") add("error", `${flag} must be true or false`);
  }
  const lines = text.split(/\r?\n/).length;
  if (lines > 500) add("warning", `SKILL.md has ${lines} lines (> 500); move detail into supporting files`);
  // Supporting files referenced as Markdown links must exist
  for (const m of body.matchAll(/\]\((?!https?:|#)([^)]+)\)/g)) {
    if (!fs.existsSync(path.join(dir, m[1]!))) add("error", `linked file not found: ${m[1]}`);
  }
  // Scripts/templates referenced through ${CLAUDE_SKILL_DIR} must exist
  for (const m of body.matchAll(/\$\{CLAUDE_SKILL_DIR\}\/([^\s`"')]+)/g)) {
    if (!fs.existsSync(path.join(dir, m[1]!))) add("error", `referenced file not found: ${m[1]}`);
  }
  if (/\$ARGUMENTS|\$\d|\$\{?\w/.test(body) === false && fm["argument-hint"]) add("warning", "argument-hint is set but the body never uses $ARGUMENTS (arguments will be appended)");
  return issues;
}

export function validateAgent(file: string): Issue[] {
  const issues: Issue[] = [];
  const add = (level: Issue["level"], message: string) => issues.push({ level, file, message });
  const { data, body, error } = parseFrontmatter(fs.readFileSync(file, "utf8"));
  if (error || !data) return [{ level: "error", file, message: error ? `frontmatter YAML error: ${error}` : "missing YAML frontmatter" }];
  if (!data.name) add("error", "missing required field: name");
  else if (String(data.name).includes(":") || String(data.name).startsWith("-")) add("error", "name must not contain ':' or start with '-'");
  if (!data.description) add("error", "missing required field: description");
  for (const key of Object.keys(data)) if (!AGENT_FIELDS.has(key)) add("warning", `unknown field "${key}" (ignored)`);
  if (data.model !== undefined && !MODELS.has(String(data.model)) && !/^claude-/.test(String(data.model))) add("error", `model must be sonnet|opus|haiku|fable|inherit or a full model id`);
  if (data.permissionMode !== undefined && !PERMISSION_MODES.has(String(data.permissionMode))) add("error", `invalid permissionMode "${data.permissionMode}"`);
  if (data.color !== undefined && !COLORS.has(String(data.color))) add("warning", `color "${data.color}" is not one of ${[...COLORS].join(", ")}`);
  if (data.effort !== undefined && !EFFORTS.has(String(data.effort))) add("error", `invalid effort "${data.effort}"`);
  if (data.memory !== undefined && !["user", "project", "local"].includes(String(data.memory))) add("error", "memory must be user, project or local");
  if (!body.trim()) add("error", "empty body — the body is the subagent's system prompt");
  return issues;
}

export function validateHooksObject(hooks: unknown, file: string): Issue[] {
  const issues: Issue[] = [];
  if (!hooks || typeof hooks !== "object") return [{ level: "error", file, message: "hooks must be an object keyed by event name" }];
  for (const [event, groups] of Object.entries(hooks as Record<string, unknown>)) {
    if (!HOOK_EVENTS.has(event)) issues.push({ level: "error", file, message: `unknown hook event "${event}"` });
    if (!Array.isArray(groups)) {
      issues.push({ level: "error", file, message: `hooks.${event} must be an array of matcher groups` });
      continue;
    }
    for (const g of groups as { hooks?: { type?: string }[] }[]) {
      if (!Array.isArray(g.hooks) || !g.hooks.length) issues.push({ level: "error", file, message: `hooks.${event}: each group needs a non-empty "hooks" array` });
      for (const h of g.hooks ?? []) if (!HANDLER_TYPES.has(String(h.type))) issues.push({ level: "error", file, message: `hooks.${event}: unknown handler type "${h.type}"` });
    }
  }
  return issues;
}

export function validatePlugin(dir: string): Issue[] {
  const issues: Issue[] = [];
  const manifestPath = path.join(dir, ".claude-plugin", "plugin.json");
  if (fs.existsSync(manifestPath)) {
    let m: Record<string, unknown> = {};
    try {
      m = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    } catch (e) {
      return [{ level: "error", file: manifestPath, message: `plugin.json is not valid JSON: ${(e as Error).message}` }];
    }
    const add = (level: Issue["level"], message: string) => issues.push({ level, file: manifestPath, message });
    const name = String(m.name ?? "");
    if (!name) add("error", "plugin.json requires name");
    else {
      if (!KEBAB.test(name)) add("warning", "plugin name should be kebab-case");
      if (/^(claude-|anthropic-|anthropics-|cc-plugin-)/.test(name) || ["claude", "anthropic", "anthropics", "claude-code", "claude-mods"].includes(name)) add("error", `plugin name "${name}" is reserved`);
    }
    for (const k of ["version", "description", "author"]) if (m[k] === undefined) add("warning", `missing ${k} (claude plugin validate warns)`);
    for (const key of ["skills", "commands", "agents", "hooks", "mcpServers", "outputStyles", "lspServers"]) {
      const v = m[key];
      const paths = typeof v === "string" ? [v] : Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
      for (const p of paths as string[]) {
        if (!(p.startsWith("./") || (key === "skills" && p === "."))) add("error", `${key} path "${p}" must start with ./`);
        else if (p.includes("..")) add("error", `${key} path "${p}" contains ..`);
        else if (!fs.existsSync(path.join(dir, p))) add("error", `${key} path not found: ${p}`);
      }
    }
  }
  if (fs.existsSync(path.join(dir, "CLAUDE.md"))) issues.push({ level: "warning", file: path.join(dir, "CLAUDE.md"), message: "CLAUDE.md at a plugin root is not loaded; put instructions in a skill" });
  const skillsDir = path.join(dir, "skills");
  if (fs.existsSync(skillsDir)) for (const s of fs.readdirSync(skillsDir)) issues.push(...validateSkill(path.join(skillsDir, s)));
  const agentsDir = path.join(dir, "agents");
  if (fs.existsSync(agentsDir)) for (const a of fs.readdirSync(agentsDir).filter((f) => f.endsWith(".md"))) issues.push(...validateAgent(path.join(agentsDir, a)));
  const hooksFile = path.join(dir, "hooks", "hooks.json");
  if (fs.existsSync(hooksFile)) {
    const parsed = JSON.parse(fs.readFileSync(hooksFile, "utf8"));
    if (!parsed.hooks) issues.push({ level: "error", file: hooksFile, message: 'hooks.json must wrap the event map in a top-level "hooks" key' });
    else issues.push(...validateHooksObject(parsed.hooks, hooksFile));
    for (const m of JSON.stringify(parsed).matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/([^"\\\s]+)/g)) {
      if (!fs.existsSync(path.join(dir, m[1]!))) issues.push({ level: "error", file: hooksFile, message: `hook script not found: ${m[1]}` });
    }
  }
  return issues;
}

export function validateMarketplace(file: string): Issue[] {
  const issues: Issue[] = [];
  const add = (level: Issue["level"], message: string) => issues.push({ level, file, message });
  const m = JSON.parse(fs.readFileSync(file, "utf8")) as { name?: string; owner?: { name?: string }; plugins?: { name?: string; source?: unknown }[]; description?: string };
  if (!m.name || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(m.name) || m.name.includes("..")) add("error", "marketplace name is required (letters, digits, . _ -; starts with letter/digit)");
  if (!m.owner?.name) add("error", "owner.name is required");
  if (!Array.isArray(m.plugins)) add("error", "plugins array is required");
  if (!m.description) add("warning", "description missing");
  const root = path.dirname(path.dirname(file)); // .claude-plugin/.. = marketplace root
  for (const p of m.plugins ?? []) {
    if (!p.name || !p.source) add("error", "each plugin entry needs name and source");
    if (typeof p.source === "string") {
      if (p.source.includes("..")) add("error", `source "${p.source}" contains ..`);
      else if (p.source.startsWith("./") && !fs.existsSync(path.join(root, p.source))) add("error", `plugin source not found: ${p.source}`);
    }
  }
  return issues;
}

/** Validate everything under a project root. */
export function validateTree(root: string): Issue[] {
  const issues: Issue[] = [];
  const skills = path.join(root, ".claude", "skills");
  if (fs.existsSync(skills)) for (const s of fs.readdirSync(skills)) issues.push(...validateSkill(path.join(skills, s)));
  const agents = path.join(root, ".claude", "agents");
  if (fs.existsSync(agents)) for (const a of fs.readdirSync(agents).filter((f) => f.endsWith(".md"))) issues.push(...validateAgent(path.join(agents, a)));
  const plugins = path.join(root, "plugins");
  if (fs.existsSync(plugins)) for (const p of fs.readdirSync(plugins)) issues.push(...validatePlugin(path.join(plugins, p)));
  const marketplace = path.join(root, ".claude-plugin", "marketplace.json");
  if (fs.existsSync(marketplace)) issues.push(...validateMarketplace(marketplace));
  return issues;
}
