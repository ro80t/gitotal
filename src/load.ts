import { env } from "void/env";
import { getProfile, type Profile } from "./profile";
import { HttpError } from "./providers";
import { isGithubLogin } from "./redirect";

export type LoadResult =
  | { status: 200; profile: Profile }
  | { status: 400 | 404 | 502 | 503; error: string };

const isGithubRateLimit = (e: unknown) =>
  e instanceof HttpError && e.host === "api.github.com" && (e.status === 403 || e.status === 429);

/**
 * Loads a profile for the page loader and the JSON API, mapping failures to HTTP statuses:
 * 400 invalid username, 404 unknown GitHub user, 503 GitHub rate limit, 502 any other upstream
 * error. Never throws. GITHUB_TOKEN is optional.
 *
 * @example
 * const result = await loadProfile("ro80t");
 * if (result.status === 200) render(result.profile);
 */
export async function loadProfile(username: string): Promise<LoadResult> {
  if (!isGithubLogin(username)) return { status: 400, error: "Invalid GitHub username" };

  try {
    const profile = await getProfile(username, env.GITHUB_TOKEN || undefined);

    return profile
      ? { status: 200, profile }
      : { status: 404, error: `GitHub user "${username}" was not found` };
  } catch (e) {
    console.error(e);

    if (isGithubRateLimit(e)) {
      return { status: 503, error: "GitHub's API rate limit was reached. Please try again later." };
    }
    return { status: 502, error: "Could not reach GitHub. Please try again later." };
  }
}
