import { defineConfig } from "void/config";

export default defineConfig({
  // Mirrors the dashboard settings so Void can republish without dropping traffic.
  cloudflare: {
    routes: [{ pattern: "gitotal.com", custom_domain: true }],
    workers_dev: true,
    preview_urls: true,
    // Workers Logs: keeps console output (e.g. upstream 403 reasons) searchable in the dashboard.
    observability: { enabled: true },
  },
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
  // Nonce-based policy from Void. Avatars come from any self-hosted instance, so images allow https:.
  csp: {
    report: false,
    directives: {
      imgSrc: ["'self'", "data:", "https:"],
      frameAncestors: ["'none'"],
    },
  },
  routing: {
    alwaysUseHttps: true,
    headers: {
      "/*": [
        "X-Content-Type-Options: nosniff",
        "Referrer-Policy: strict-origin-when-cross-origin",
        "X-Frame-Options: DENY",
        "Strict-Transport-Security: max-age=31536000",
        "Permissions-Policy: camera=(), microphone=(), geolocation=()",
      ],
    },
  },
});
