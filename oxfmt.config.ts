import { defineConfig } from "oxfmt";

export default defineConfig({
  semi: true,
  useTabs: false,
  tabWidth: 2,
  singleQuote: false,
  printWidth: 100,
  ignorePatterns: [
    ".agents/**",
    ".claude/**",
    "skills-lock.json",
    ".void/**",
    ".cloudflare/**",
    "dist/**",
    "playwright-report/**",
    "test-results/**",
  ],
});
