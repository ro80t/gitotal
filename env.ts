import { defineEnv, string } from "void/env";

export default defineEnv({
  // Optional: raises GitHub's API limit from 60 to 5000 requests/hour. Set with `void secret put GITHUB_TOKEN`.
  GITHUB_TOKEN: string().optional(),
});
