import { defineMiddleware } from "void";
import { redirectTarget } from "../src/redirect";

export default defineMiddleware(async (c, next) => {
  const to = redirectTarget(c.req.path);

  return to ? c.redirect(to, 301) : next();
});
