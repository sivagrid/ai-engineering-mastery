import { defineConfig } from "vitest/config";

// Note: esbuild (used by Vitest and tsx) supports legacy decorators but does NOT emit decorator metadata.
// This project therefore uses explicit @Inject(Token) in every constructor, so NestJS DI works without SWC.
export default defineConfig({
  test: { include: ["test/**/*.test.ts"] },
});
