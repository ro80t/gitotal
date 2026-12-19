import { defineConfig } from "void/config";

export default defineConfig({
  head: {
    title: "gitotal — all your Git stats in one place",
    titleTemplate: "%s | gitotal",
    htmlAttrs: { lang: "en" },
    meta: [
      { charset: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "theme-color", content: "#0f172a" },
      { property: "og:site_name", content: "gitotal" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:image", content: "/icon-512.png" },
    ],
    link: [
      { rel: "icon", href: "/favicon.ico", sizes: "48x48" },
      { rel: "icon", href: "/icon.svg", type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
  },
  routing: {
    alwaysUseHttps: true,
    headers: {
      "/*": ["X-Content-Type-Options: nosniff", "Referrer-Policy: strict-origin-when-cross-origin"],
    },
  },
});
