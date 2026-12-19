import { defineConfig, devices } from "@playwright/test";

// CI tests the production build (`vite preview` runs it in workerd); locally the dev server is faster.
const server = process.env.CI
  ? { command: "bun run preview", url: "http://localhost:4173" }
  : { command: "bun run dev", url: "http://localhost:5173" };

export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL: server.url },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: { ...server, reuseExistingServer: !process.env.CI },
});
