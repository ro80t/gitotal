import { defineHead } from "void";
import { SITE_URL } from "../src/site";

export const head = defineHead(() => ({
  title: "Terms of use",
  meta: [{ name: "description", content: "The terms for using gitotal and its JSON API." }],
  link: [{ rel: "canonical", href: `${SITE_URL}/terms` }],
}));
