import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isReadOnly, loadAgents, parallelReviewCommands, parseAgent, toCliAgentsJson, tools, validateAgents } from "../src/agents.js";

const dir = path.resolve(import.meta.dirname, "../.claude/agents");
const agents = loadAgents(dir);

describe("agent library", () => {
  it("loads all seven agents with name, description and prompt", () => {
    expect(agents.map((a) => a.name)).toEqual(["architect", "code-reviewer", "debugger", "docs-writer", "migration-reviewer", "security-auditor", "test-writer"]);
    for (const a of agents) {
      expect(a.description.length).toBeGreaterThan(30);
      expect(a.prompt.length).toBeGreaterThan(50);
    }
  });
  it("passes validation, including the team's read-only reviewer policy", () => {
    expect(validateAgents(agents)).toEqual([]);
  });
  it("reviewers and auditors are read-only; writers have write tools", () => {
    const byName = Object.fromEntries(agents.map((a) => [a.name, a]));
    expect(isReadOnly(byName["security-auditor"]!)).toBe(true);
    expect(isReadOnly(byName["migration-reviewer"]!)).toBe(true);
    expect(tools(byName["test-writer"]!)).toContain("Write");
  });
});

describe("--agents JSON", () => {
  const json = toCliAgentsJson(agents);
  it("uses prompt for the body and drops color", () => {
    expect(json["code-reviewer"]).toMatchObject({ description: expect.any(String), prompt: expect.stringContaining("senior"), model: "sonnet", tools: ["Read", "Grep", "Glob", "Bash"] });
    expect(json["code-reviewer"]).not.toHaveProperty("color");
  });
  it("keeps other frontmatter fields such as permissionMode and effort", () => {
    expect(json.architect).toMatchObject({ permissionMode: "plan", model: "opus" });
    expect(json["security-auditor"]).toMatchObject({ effort: "high" });
  });
});

describe("validation catches problems", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "agents-"));
  it("flags missing fields, bad enums and policy violations", () => {
    fs.writeFileSync(path.join(tmp, "a.md"), "---\nname: sloppy-reviewer\ndescription: short\ntools: Read, Edit\nmodel: gpt-4\npermissionMode: bypassPermissions\n---\nReview stuff carefully please, thanks.\n");
    const errors = validateAgents([parseAgent(path.join(tmp, "a.md"))]).join("\n");
    expect(errors).toMatch(/description too short/);
    expect(errors).toMatch(/invalid model/);
    expect(errors).toMatch(/must be read-only/);
    expect(errors).toMatch(/bypassPermissions/);
  });
  it("rejects files without frontmatter", () => {
    fs.writeFileSync(path.join(tmp, "b.md"), "no frontmatter");
    expect(() => parseAgent(path.join(tmp, "b.md"))).toThrow(/frontmatter/);
  });
});

describe("parallel review recipe", () => {
  it("builds one headless command per reviewer with read-only tools", () => {
    const cmds = parallelReviewCommands(agents, ["code-reviewer", "security-auditor"]);
    expect(cmds).toHaveLength(2);
    expect(cmds[0]).toMatch(/claude -p/);
    expect(cmds[0]).toMatch(/--agents '/);
    expect(cmds[1]).toMatch(/review-security-auditor\.json/);
  });
});
