import { defineHandler } from "void";
import { LAYOUTS, renderCard, type Layout } from "../../src/card";
import { loadProfile } from "../../src/load";

// GET /card/ro80t.svg?theme=dark&layout=compact — a README card, served straight from the profile.
export const GET = defineHandler(async (c) => {
  const theme = c.req.query("theme") === "dark" ? "dark" : "light";
  const layout = c.req.query("layout") ?? "stats";
  if (!(LAYOUTS as readonly string[]).includes(layout)) {
    return c.text(`Unknown layout. Use one of: ${LAYOUTS.join(", ")}`, 400);
  }

  const result = await loadProfile(c.req.param("username") ?? "");
  if (result.status !== 200) return c.text(result.error, result.status);

  return c.body(renderCard(result.profile, theme, layout as Layout), 200, {
    "content-type": "image/svg+xml; charset=utf-8",
    "cache-control": "public, max-age=600",
    // Opened directly, the SVG is a document: forbid scripts and loads as defense in depth.
    "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'",
    "x-content-type-options": "nosniff",
  });
});
