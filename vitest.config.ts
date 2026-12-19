import { defineConfig } from "vitest/config";

// Separate from vite.config.ts so unit tests don't boot the Void/Workers toolchain.
export default defineConfig({
  test: { include: ["tests/**/*.test.ts"] },
});
