import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src"), "server-only": path.resolve(import.meta.dirname, "tests/stubs/server-only.ts") } },
  test: { include: ["tests/perf/**/*.test.ts"], environment: "node", setupFiles: ["tests/integration/setup.ts"], fileParallelism: false, testTimeout: 300_000, hookTimeout: 300_000 },
});
