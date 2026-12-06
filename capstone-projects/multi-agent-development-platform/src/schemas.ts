import { z } from "zod";

/** Typed artefacts exchanged between agents (Book 12: typed hand-offs, not transcripts). */
export const Story = z.object({ id: z.string(), title: z.string(), acceptance: z.array(z.string()).min(1) });
export const Plan = z.object({ summary: z.string(), stories: z.array(Story).min(1) });

export const Field = z.object({ name: z.string(), type: z.enum(["string", "number", "boolean", "date", "string[]"]) });
export const Endpoint = z.object({ method: z.enum(["GET", "POST", "PATCH", "PUT", "DELETE"]), path: z.string(), storyId: z.string(), description: z.string() });
export const ArchitectureDoc = z.object({
  entity: z.object({ name: z.string(), plural: z.string(), fields: z.array(Field).min(1) }),
  endpoints: z.array(Endpoint).min(1),
  components: z.array(z.object({ name: z.string(), storyId: z.string() })),
  decisions: z.array(z.string()),
});

export const Owner = z.enum(["frontend", "backend", "qa"]);
export const Artifact = z.object({ path: z.string(), owner: Owner, content: z.string() });

export const QaReport = z.object({
  coverage: z.array(z.object({ storyId: z.string(), criteria: z.string(), testedBy: z.array(z.string()) })),
  missing: z.array(z.string()),
});

export const Finding = z.object({ severity: z.enum(["blocker", "major", "minor"]), owner: Owner, path: z.string(), message: z.string() });
export const Review = z.object({ iteration: z.number().int(), findings: z.array(Finding), approved: z.boolean() });

export const Approval = z.object({ stage: z.enum(["architecture", "release"]), approved: z.boolean(), reviewer: z.string(), comment: z.string().optional(), at: z.string() });
export const LogEntry = z.object({ at: z.string(), node: z.string(), agent: z.string(), message: z.string(), ms: z.number(), tokens: z.number().optional() });

export type Plan = z.infer<typeof Plan>;
export type ArchitectureDoc = z.infer<typeof ArchitectureDoc>;
export type Artifact = z.infer<typeof Artifact>;
export type QaReport = z.infer<typeof QaReport>;
export type Finding = z.infer<typeof Finding>;
export type Review = z.infer<typeof Review>;
export type Approval = z.infer<typeof Approval>;
export type LogEntry = z.infer<typeof LogEntry>;
export type Owner = z.infer<typeof Owner>;
