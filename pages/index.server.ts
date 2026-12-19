import { defineHead } from "void";
import { SITE_URL } from "../src/site";

const description =
  "gitotal collects your public statistics from GitHub, GitLab, Gitea and Forgejo into one page. " +
  "Link accounts with a config.json in your profile repository — no sign-up.";

export const head = defineHead(() => ({
  title: "gitotal — all your Git stats in one place",
  titleTemplate: "",
  meta: [
    { name: "description", content: description },
    { property: "og:title", content: "gitotal — all your Git stats in one place" },
    { property: "og:description", content: description },
    { property: "og:url", content: SITE_URL },
  ],
  link: [{ rel: "canonical", href: `${SITE_URL}/` }],
  script: [
    {
      type: "application/ld+json",
      innerHTML: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: "gitotal",
        url: SITE_URL,
        description,
      }),
    },
  ],
}));
