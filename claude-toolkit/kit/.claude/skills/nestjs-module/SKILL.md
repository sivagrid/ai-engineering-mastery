---
description: Scaffolds a NestJS feature module (controller, service, Zod-validated DTOs, unit and e2e tests) following team conventions. Use when the user asks to create a new module, resource, endpoint group or feature in the API.
argument-hint: "[module-name]"
allowed-tools: Read Glob Grep Write Bash(npx vitest *)
---

# New NestJS module: $ARGUMENTS

Follow [conventions.md](conventions.md) exactly.

1. Read one existing module under `src/` to mirror structure and naming.
2. Create `src/$ARGUMENTS/` with `$ARGUMENTS.module.ts`, `$ARGUMENTS.controller.ts`, `$ARGUMENTS.service.ts`, `dto.ts`.
3. Create `test/$ARGUMENTS.e2e.test.ts` (Nest testing module, `app.listen(0)`, `fetch`).
4. Register the module in `AppModule`.
5. Run `npx vitest run test/$ARGUMENTS.e2e.test.ts` and report the result honestly.
