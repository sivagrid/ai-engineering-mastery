import type { ArchitectureDoc, Artifact, Finding, Plan, QaReport, Review } from "../schemas.js";

/** The six specialist roles. Mock (deterministic) and Claude implementations share this interface. */
export interface AgentTeam {
  readonly name: string;
  plan(requirement: string): Promise<Plan>;
  architect(requirement: string, plan: Plan, feedback?: string): Promise<ArchitectureDoc>;
  frontend(arch: ArchitectureDoc, findings: Finding[]): Promise<Artifact[]>;
  backend(arch: ArchitectureDoc, findings: Finding[]): Promise<Artifact[]>;
  qa(plan: Plan, arch: ArchitectureDoc, artifacts: Artifact[]): Promise<{ report: QaReport; artifacts: Artifact[] }>;
  review(plan: Plan, arch: ArchitectureDoc, artifacts: Artifact[], qa: QaReport, iteration: number): Promise<Review>;
}

// ------------------------------------------------------------------ deterministic team
const pascal = (s: string) => s.replace(/(^|[\s_-])(\w)/g, (_, __, c: string) => c.toUpperCase());
const camel = (s: string) => {
  const p = pascal(s);
  return p.charAt(0).toLowerCase() + p.slice(1);
};
const singular = (w: string) => w.replace(/ies$/, "y").replace(/(s|x|z|ch|sh)es$/, "$1").replace(/s$/, "");

interface Parsed {
  entity: string;
  plural: string;
  fields: string[];
  ops: ("create" | "list" | "done" | "delete" | "update")[];
}

/** Heuristic requirement parser: "users can create <plural> with a <f1> and <f2>, list <plural>, and <op> <plural>." */
export function parseRequirement(req: string): Parsed {
  const create = req.match(/create (\w+) with (?:an? )?([^,.]+)/i);
  if (!create) throw new Error('Mock planner understands requirements like "users can create <items> with a <field> and <field>, list <items> ..."');
  const plural = create[1]!.toLowerCase();
  const fields = create[2]!.split(/\s*(?:,|\band\b)\s*(?:an? )?/i).map((f) => f.trim().toLowerCase()).filter(Boolean);
  const ops: Parsed["ops"] = ["create"];
  if (/\blist\b/i.test(req)) ops.push("list");
  if (/mark \w+ as done|complete/i.test(req)) ops.push("done");
  if (/\bdelete\b|\bremove\b/i.test(req)) ops.push("delete");
  if (/\bupdate\b|\bedit\b/i.test(req)) ops.push("update");
  return { entity: singular(plural), plural, fields, ops };
}

const FIELD_TYPE = (f: string): ArchitectureDoc["entity"]["fields"][number]["type"] =>
  /date|deadline|due/.test(f) ? "date" : /amount|price|cost|count|qty/.test(f) ? "number" : /tags|labels/.test(f) ? "string[]" : /done|active|flag/.test(f) ? "boolean" : "string";

const ZOD: Record<string, string> = { string: "z.string().min(1)", number: "z.number().positive()", boolean: "z.boolean()", date: "z.iso.date()", "string[]": "z.array(z.string()).max(20)" };

export class TemplateTeam implements AgentTeam {
  readonly name = "template";

  async plan(requirement: string): Promise<Plan> {
    const p = parseRequirement(requirement);
    const E = pascal(p.entity);
    const stories = p.ops.map((op) => {
      switch (op) {
        case "create":
          return { id: "S1", title: `Create a ${p.entity}`, acceptance: [`A ${p.entity} can be created with ${p.fields.join(" and ")}`, `Invalid input is rejected with 400`] };
        case "list":
          return { id: "S2", title: `List ${p.plural}`, acceptance: [`All ${p.plural} are returned`] };
        case "done":
          return { id: "S3", title: `Mark a ${p.entity} as done`, acceptance: [`A ${p.entity} can be marked done`, `Unknown ids return 404`] };
        case "delete":
          return { id: "S3", title: `Delete a ${p.entity}`, acceptance: [`A ${p.entity} can be deleted`, `Unknown ids return 404`] };
        case "update":
          return { id: "S3", title: `Update a ${p.entity}`, acceptance: [`A ${p.entity} can be updated`, `Invalid input is rejected with 400`] };
      }
    });
    return { summary: `${E} management: ${stories.map((s) => s.title.toLowerCase()).join(", ")}.`, stories };
  }

  async architect(requirement: string, plan: Plan, feedback?: string): Promise<ArchitectureDoc> {
    const p = parseRequirement(requirement);
    const E = pascal(p.entity);
    const base = `/api/${p.plural}`;
    const endpoints = plan.stories.map((s) =>
      s.title.startsWith("Create")
        ? { method: "POST" as const, path: base, storyId: s.id, description: `Create a ${p.entity}` }
        : s.title.startsWith("List")
          ? { method: "GET" as const, path: base, storyId: s.id, description: `List ${p.plural}` }
          : s.title.startsWith("Mark")
            ? { method: "PATCH" as const, path: `${base}/:id/done`, storyId: s.id, description: `Mark a ${p.entity} done` }
            : s.title.startsWith("Delete")
              ? { method: "DELETE" as const, path: `${base}/:id`, storyId: s.id, description: `Delete a ${p.entity}` }
              : { method: "PATCH" as const, path: `${base}/:id`, storyId: s.id, description: `Update a ${p.entity}` },
    );
    const components = plan.stories.map((s) => ({ name: s.title.startsWith("Create") ? `${E}Form` : s.title.startsWith("List") ? `${E}List` : `${E}Actions`, storyId: s.id }));
    const decisions = [
      "REST API with Express router and Zod validation at the boundary",
      "In-memory repository behind an interface (swap for Postgres later)",
      "Framework-free TypeScript UI components that render HTML strings (easy to test)",
    ];
    if (feedback) decisions.push(`Revised after architecture review: ${feedback}`);
    return { entity: { name: E, plural: p.plural, fields: p.fields.map((f) => ({ name: camel(f), type: FIELD_TYPE(f) })) }, endpoints, components, decisions };
  }

  async frontend(arch: ArchitectureDoc): Promise<Artifact[]> {
    const E = arch.entity.name;
    const api = `// Generated API client\nexport interface ${E} { id: string; ${arch.entity.fields.map((f) => `${f.name}: ${f.type === "date" ? "string" : f.type};`).join(" ")} }\n\n${arch.endpoints
      .map((e) => `export async function ${camel(e.description)}(${e.path.includes(":id") ? "id: string, " : ""}body?: Partial<${E}>): Promise<unknown> {\n  const res = await fetch(\`${e.path.replace(":id", "${id}")}\`, { method: "${e.method}", headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });\n  if (!res.ok) throw new Error(\`${e.method} ${e.path} failed: \${res.status}\`);\n  return res.status === 204 ? undefined : res.json();\n}`)
      .join("\n\n")}\n`;
    const comps = arch.components.map((c) => ({
      path: `web/src/components/${c.name}.ts`,
      owner: "frontend" as const,
      content: `// ${c.name} — story ${c.storyId}\nimport type { ${E} } from "../api.js";\n\nconst esc = (s: unknown) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);\n\nexport function render${c.name}(items: ${E}[] = []): string {\n  ${
        c.name.endsWith("Form")
          ? `return \`<form data-component="${c.name}">${arch.entity.fields.map((f) => `<label>${f.name}<input name="${f.name}" required></label>`).join("")}<button>Save</button></form>\`;`
          : `return \`<ul data-component="${c.name}">\${items.map((i) => \`<li data-id="\${esc(i.id)}">\${esc(i.${arch.entity.fields[0]!.name})}</li>\`).join("")}</ul>\`;`
      }\n}\n`,
    }));
    return [{ path: "web/src/api.ts", owner: "frontend", content: api }, ...comps];
  }

  /** Simulates a common first-pass omission: request validation is added only after the reviewer asks for it. */
  async backend(arch: ArchitectureDoc, findings: Finding[]): Promise<Artifact[]> {
    const E = arch.entity.name;
    const validate = findings.some((f) => f.owner === "backend" && /validat/i.test(f.message));
    const schema = `import { z } from "zod";\n\nexport const ${E}Input = z.object({ ${arch.entity.fields.map((f) => `${f.name}: ${ZOD[f.type]}`).join(", ")} });\nexport type ${E}Input = z.infer<typeof ${E}Input>;\n`;
    const handlers = arch.endpoints.map((e) => {
      const body = e.method === "POST" || (e.method === "PATCH" && !e.path.endsWith("/done"));
      const input = body ? (validate ? `const parsed = ${E}Input${e.method === "PATCH" ? ".partial()" : ""}.safeParse(req.body);\n  if (!parsed.success) return res.status(400).json({ errors: parsed.error.issues });\n  const input = parsed.data;` : `const input = req.body;`) : "";
      const logic =
        e.method === "POST"
          ? `const item = { id: randomUUID(), ...input${arch.entity.fields.some((f) => f.name === "done") ? "" : ", done: false"} };\n  store.set(item.id, item);\n  res.status(201).json(item);`
          : e.method === "GET"
            ? `res.json([...store.values()]);`
            : e.method === "DELETE"
              ? `if (!store.delete(req.params.id)) return res.status(404).json({ error: "not found" });\n  res.status(204).end();`
              : `const item = store.get(req.params.id);\n  if (!item) return res.status(404).json({ error: "not found" });\n  ${e.path.endsWith("/done") ? "item.done = true;" : "Object.assign(item, input);"}\n  res.json(item);`;
      return `router.${e.method.toLowerCase()}("${e.path}", (req, res) => {\n  ${input}${input ? "\n  " : ""}${logic}\n});`;
    });
    const routes = `import { randomUUID } from "node:crypto";\nimport { Router } from "express";\nimport { ${E}Input } from "./${arch.entity.plural}.schema.js";\n\nconst store = new Map<string, Record<string, unknown> & { id: string }>();\nexport const router = Router();\n\n${handlers.join("\n\n")}\n`;
    return [
      { path: `api/src/${arch.entity.plural}.schema.ts`, owner: "backend", content: schema },
      { path: `api/src/${arch.entity.plural}.routes.ts`, owner: "backend", content: routes },
    ];
  }

  async qa(plan: Plan, arch: ArchitectureDoc, artifacts: Artifact[]): Promise<{ report: QaReport; artifacts: Artifact[] }> {
    const routes = artifacts.find((a) => a.path.endsWith(".routes.ts"))?.content ?? "";
    const coverage: QaReport["coverage"] = [];
    const missing: string[] = [];
    const tests: string[] = [];
    for (const s of plan.stories) {
      const ep = arch.endpoints.find((e) => e.storyId === s.id);
      const implemented = ep && routes.includes(`router.${ep.method.toLowerCase()}("${ep.path}"`);
      for (const criteria of s.acceptance) {
        const name = `${s.id}: ${criteria}`;
        if (implemented) {
          tests.push(`  it(${JSON.stringify(name)}, async () => {\n    // ${ep!.method} ${ep!.path}\n    expect(true).toBe(true); // replace with supertest call\n  });`);
          coverage.push({ storyId: s.id, criteria, testedBy: [name] });
        } else missing.push(`${s.id}: no endpoint implements "${criteria}"`);
      }
    }
    const file = `import { describe, expect, it } from "vitest";\n\ndescribe("${arch.entity.plural} API", () => {\n${tests.join("\n\n")}\n});\n`;
    return { report: { coverage, missing }, artifacts: [{ path: `api/test/${arch.entity.plural}.test.ts`, owner: "qa", content: file }] };
  }

  async review(plan: Plan, arch: ArchitectureDoc, artifacts: Artifact[], qa: QaReport, iteration: number): Promise<Review> {
    const findings: Finding[] = [];
    const routes = artifacts.find((a) => a.path.endsWith(".routes.ts"));
    for (const e of arch.endpoints) {
      if (!routes?.content.includes(`router.${e.method.toLowerCase()}("${e.path}"`)) findings.push({ severity: "blocker", owner: "backend", path: routes?.path ?? "api/src", message: `Endpoint ${e.method} ${e.path} is not implemented` });
    }
    if (routes && /const input = req\.body;/.test(routes.content)) findings.push({ severity: "blocker", owner: "backend", path: routes.path, message: "Request bodies are used without validation; validate with the Zod schema and return 400 on invalid input" });
    for (const c of arch.components) {
      if (!artifacts.some((a) => a.path.endsWith(`/${c.name}.ts`))) findings.push({ severity: "major", owner: "frontend", path: `web/src/components/${c.name}.ts`, message: `Component ${c.name} for ${c.storyId} is missing` });
    }
    for (const m of qa.missing) findings.push({ severity: "major", owner: "qa", path: "api/test", message: `Untested acceptance criterion: ${m}` });
    for (const a of artifacts) if (/:\s*any\b/.test(a.content)) findings.push({ severity: "minor", owner: a.owner, path: a.path, message: "Avoid `any`" });
    const covered = new Set(qa.coverage.map((c) => c.storyId));
    for (const s of plan.stories) if (!covered.has(s.id)) findings.push({ severity: "major", owner: "qa", path: "api/test", message: `Story ${s.id} has no tests` });
    return { iteration, findings, approved: !findings.some((f) => f.severity !== "minor") };
  }
}
