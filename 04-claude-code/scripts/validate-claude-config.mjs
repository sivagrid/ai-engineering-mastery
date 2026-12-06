#!/usr/bin/env node
/**
 * Validates a project's Claude Code configuration (offline, no Claude needed):
 *  - .claude/settings.json is strict JSON, hook events are known, hook scripts exist
 *  - permission rules look like Tool or Tool(specifier)
 *  - CLAUDE.md exists and stays under the recommended ~200 lines; @imports resolve
 *  - skills have SKILL.md with a description; rules have valid frontmatter
 * Usage: node scripts/validate-claude-config.mjs [projectDir]
 */
import fs from "node:fs";
import path from "node:path";

const KNOWN_EVENTS = new Set(["Setup", "SessionStart", "UserPromptSubmit", "UserPromptExpansion", "PreSkillShellCommand", "PreToolUse", "PermissionRequest", "PermissionDenied", "PostToolUse", "PostToolUseFailure", "PostToolBatch", "Notification", "MessageDisplay", "SubagentStart", "SubagentStop", "TaskCreated", "TaskCompleted", "Stop", "StopFailure", "TeammateIdle", "InstructionsLoaded", "ConfigChange", "CwdChanged", "DirectoryAdded", "FileChanged", "WorktreeCreate", "WorktreeRemove", "PreCompact", "PostCompact", "PreModelSwitch", "PostModelSwitch", "Elicitation", "ElicitationResult", "SessionEnd"]);
const HANDLER_TYPES = new Set(["command", "http", "mcp_tool", "prompt", "agent"]);
const RULE = /^[A-Za-z_][\w-]*(\(.+\))?$|^mcp__[\w-]+(__[\w*-]+)?$/;

export function validateProject(dir) {
  const errors = [];
  const warnings = [];
  const settingsPath = path.join(dir, ".claude", "settings.json");
  if (fs.existsSync(settingsPath)) {
    let settings;
    try {
      settings = JSON.parse(fs.readFileSync(settingsPath, "utf8"));
    } catch (e) {
      errors.push(`settings.json is not strict JSON: ${e.message}`);
    }
    if (settings) {
      for (const list of ["allow", "ask", "deny"]) {
        for (const rule of settings.permissions?.[list] ?? []) if (!RULE.test(rule)) errors.push(`permissions.${list}: malformed rule "${rule}"`);
      }
      for (const [event, groups] of Object.entries(settings.hooks ?? {})) {
        if (!KNOWN_EVENTS.has(event)) errors.push(`hooks: unknown event "${event}"`);
        for (const group of groups) {
          for (const h of group.hooks ?? []) {
            if (!HANDLER_TYPES.has(h.type)) errors.push(`hooks.${event}: unknown handler type "${h.type}"`);
            if (h.type === "command") {
              const script = h.command?.match(/\$\{CLAUDE_PROJECT_DIR\}\/([^"\s]+)/)?.[1];
              if (script && !fs.existsSync(path.join(dir, script))) errors.push(`hooks.${event}: script not found: ${script}`);
            }
          }
        }
      }
    }
  } else warnings.push("no .claude/settings.json");

  const claudeMd = path.join(dir, "CLAUDE.md");
  if (fs.existsSync(claudeMd)) {
    const text = fs.readFileSync(claudeMd, "utf8");
    const lines = text.split(/\r?\n/).length;
    if (lines > 200) warnings.push(`CLAUDE.md has ${lines} lines (> 200 recommended); move detail into .claude/rules/ or skills`);
    for (const m of text.matchAll(/^@(\S+)/gm)) if (!fs.existsSync(path.join(dir, m[1]))) errors.push(`CLAUDE.md import not found: ${m[1]}`);
  } else warnings.push("no CLAUDE.md");

  const skillsDir = path.join(dir, ".claude", "skills");
  if (fs.existsSync(skillsDir)) {
    for (const name of fs.readdirSync(skillsDir)) {
      const file = path.join(skillsDir, name, "SKILL.md");
      if (!fs.existsSync(file)) { errors.push(`skill "${name}" has no SKILL.md`); continue; }
      const fm = fs.readFileSync(file, "utf8").match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1];
      if (!fm || !/^description:\s*\S/m.test(fm)) warnings.push(`skill "${name}" has no description (Claude can't decide when to use it)`);
    }
  }
  const rulesDir = path.join(dir, ".claude", "rules");
  if (fs.existsSync(rulesDir)) {
    for (const f of fs.readdirSync(rulesDir).filter((x) => x.endsWith(".md"))) {
      const text = fs.readFileSync(path.join(rulesDir, f), "utf8");
      if (text.startsWith("---") && !/^---\r?\n[\s\S]*?\r?\n---/.test(text)) errors.push(`rule ${f}: unterminated frontmatter`);
    }
  }
  return { errors, warnings };
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("validate-claude-config.mjs")) {
  const dir = path.resolve(process.argv[2] ?? ".");
  const { errors, warnings } = validateProject(dir);
  warnings.forEach((w) => console.log(`warning: ${w}`));
  errors.forEach((e) => console.log(`error:   ${e}`));
  console.log(errors.length ? `\n${errors.length} error(s)` : "\nClaude Code configuration OK");
  process.exit(errors.length ? 1 : 0);
}
