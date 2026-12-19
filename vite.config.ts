import { voidVue } from "@void/vue/plugin";
import { defineConfig } from "vite";
import { voidPlugin } from "void";

export default defineConfig({
  plugins: [voidPlugin(), voidVue()],
  // Changes on every build, so each deploy starts with an empty profile cache.
  define: { __BUILD_ID__: JSON.stringify(Date.now().toString(36)) },
});
