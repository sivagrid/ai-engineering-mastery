import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkSql } from "../.claude/skills/sql-safety-check/scripts/check-sql.mjs";
import { findSecret } from "../plugins/eng-standards/scripts/no-secrets.mjs";
import { parseFrontmatter, validateAgent, validateMarketplace, validatePlugin, validateSkill, validateTree } from "../src/validate.js";

const root = path.resolve(import.meta.dirname, "..");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "skills-"));
const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

describe("bundled extensions", () => {
  it("every skill, agent, plugin and the marketplace in this project validate without errors", () => {
    const errors = validateTree(root).filter((i) => i.level === "error");
    expect(errors).toEqual([]);
  });
  it("covers the expected skills", () => {
    expect(fs.readdirSync(path.join(root, ".claude/skills")).sort()).toEqual(["api-design-review", "pr-description", "release-notes", "sql-safety-check", "write-adr"]);
  });
});

describe("skill validation", () => {
  it("parses frontmatter", () => {
    expect(parseFrontmatter("---\ndescription: hi\n---\nbody")).toEqual({ data: { description: "hi" }, body: "body" });
  });
  it("flags missing description, broken YAML, missing linked files and bad fields", () => {
    const dir = tmp();
    write(path.join(dir, "Bad_Skill/SKILL.md"), "---\nmodel: [unclosed\n---\nSee [ref](reference.md)\n");
    const issues = validateSkill(path.join(dir, "Bad_Skill"));
    const text = issues.map((i) => i.message).join("\n");
    expect(text).toMatch(/does not parse/);
    expect(text).toMatch(/missing description/);
    expect(text).toMatch(/linked file not found: reference.md/);
    expect(text).toMatch(/kebab-case/);
    write(path.join(dir, "x/SKILL.md"), "---\ndescription: A sufficiently long description of when to use it.\neffort: turbo\ncolour: red\n---\nRun ${CLAUDE_SKILL_DIR}/scripts/missing.sh\n");
    const more = validateSkill(path.join(dir, "x")).map((i) => i.message).join("\n");
    expect(more).toMatch(/effort must be/);
    expect(more).toMatch(/unknown frontmatter field "colour"/);
    expect(more).toMatch(/referenced file not found: scripts\/missing.sh/);
  });
});

describe("agent, plugin and marketplace validation", () => {
  it("requires name and description and checks enums", () => {
    const dir = tmp();
    write(path.join(dir, "a.md"), "---\nmodel: gpt-5\npermissionMode: yolo\n---\n");
    const msgs = validateAgent(path.join(dir, "a.md")).map((i) => i.message).join("\n");
    expect(msgs).toMatch(/name/);
    expect(msgs).toMatch(/description/);
    expect(msgs).toMatch(/model must be/);
    expect(msgs).toMatch(/permissionMode/);
    expect(msgs).toMatch(/empty body/);
  });
  it("catches reserved names, bad paths and unwrapped hooks.json", () => {
    const dir = tmp();
    write(path.join(dir, ".claude-plugin/plugin.json"), JSON.stringify({ name: "claude-tools", agents: ["agents/x.md"] }));
    write(path.join(dir, "hooks/hooks.json"), JSON.stringify({ PreToolUse: [] }));
    const msgs = validatePlugin(dir).map((i) => i.message).join("\n");
    expect(msgs).toMatch(/reserved/);
    expect(msgs).toMatch(/must start with \.\//);
    expect(msgs).toMatch(/top-level "hooks" key/);
  });
  it("validates marketplace required fields", () => {
    const dir = tmp();
    write(path.join(dir, ".claude-plugin/marketplace.json"), JSON.stringify({ plugins: [{ name: "x", source: "./missing" }] }));
    const msgs = validateMarketplace(path.join(dir, ".claude-plugin/marketplace.json")).map((i) => i.message).join("\n");
    expect(msgs).toMatch(/marketplace name is required/);
    expect(msgs).toMatch(/owner.name/);
    expect(msgs).toMatch(/plugin source not found/);
  });
});

describe("skill scripts and plugin hook", () => {
  it("sql-safety-check finds dangerous statements", () => {
    const rules = checkSql("CREATE INDEX idx ON orders(created_at);\nDELETE FROM sessions;\nALTER TABLE t ADD COLUMN c text NOT NULL;").map((f) => f.rule);
    expect(rules).toEqual(expect.arrayContaining(["index-not-concurrent", "delete-without-where", "not-null-without-default"]));
    expect(checkSql("CREATE INDEX CONCURRENTLY idx ON orders(created_at);\nDELETE FROM sessions WHERE expires_at < now();")).toEqual([]);
  });
  it("sql checker CLI exits 1 on blockers", () => {
    const file = path.join(tmp(), "m.sql");
    fs.writeFileSync(file, "DROP TABLE users;");
    const r = spawnSync(process.execPath, [path.join(root, ".claude/skills/sql-safety-check/scripts/check-sql.mjs"), file], { encoding: "utf8" });
    expect(r.status).toBe(1);
    expect(JSON.parse(r.stdout).findings[0].rule).toBe("drop-table");
  });
  it("no-secrets hook denies writes containing credentials", () => {
    expect(findSecret("const k = 'sk-ant-abcdefghijklmnop'")).toBeDefined();
    const r = spawnSync(process.execPath, [path.join(root, "plugins/eng-standards/scripts/no-secrets.mjs")], {
      input: JSON.stringify({ tool_input: { file_path: "a.ts", content: "AKIAABCDEFGHIJKLMNOP" } }),
      encoding: "utf8",
    });
    expect(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision).toBe("deny");
  });
});
