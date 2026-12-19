import { defineHandler } from "void";
import { jsonSchemas } from "../../src/config";

// GET /schema/github.json, /schema/linked.json — generated from the zod schemas in src/config.ts.
export const GET = defineHandler((c) => {
  const name = c.req.param("name") ?? "";

  // Own keys only: "__proto__" or "constructor" must not resolve to Object.prototype members.
  if (!Object.hasOwn(jsonSchemas, name)) return c.notFound();

  const schema = jsonSchemas[name];

  c.header("access-control-allow-origin", "*");
  c.header("cache-control", "public, max-age=86400");
  return c.json(schema, 200, { "content-type": "application/schema+json" });
});
