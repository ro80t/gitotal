import { defineConfig } from "vitest/config";

// Separate from vite.config.ts so unit tests don't boot the Void/Workers toolchain.
export default defineConfig({
  define: { __BUILD_ID__: JSON.stringify("test") },
  test: { include: ["tests/**/*.test.ts"] },
});
