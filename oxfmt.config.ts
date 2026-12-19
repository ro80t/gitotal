import { defineConfig } from "oxfmt";

export default defineConfig({
  semi: true,
  useTabs: false,
  tabWidth: 2,
  singleQuote: false,
  printWidth: 100,
  ignorePatterns: [
    ".void/**",
    ".cloudflare/**",
    "dist/**",
    "playwright-report/**",
    "test-results/**",
  ],
});
