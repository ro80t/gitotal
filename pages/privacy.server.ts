import { defineHead } from "void";
import { SITE_URL } from "../src/site";

export const head = defineHead(() => ({
  title: "Privacy",
  meta: [{ name: "description", content: "What data gitotal reads, caches and stores." }],
  link: [{ rel: "canonical", href: `${SITE_URL}/privacy` }],
}));
