import { defineHandler } from "void";
import { loadProfile } from "../../../src/load";

export const GET = defineHandler(async (c) => {
  const result = await loadProfile(c.req.param("username") ?? "");

  c.header("access-control-allow-origin", "*");
  if (result.status !== 200) return c.json({ error: result.error }, result.status);

  c.header("cache-control", "public, max-age=600");
  return c.json(result.profile);
});
