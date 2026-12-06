import { defineConfig } from "vitest/config";

// Only our tests — generated workspaces under runs/ contain test files too.
export default defineConfig({ test: { include: ["test/**/*.test.ts"] } });
