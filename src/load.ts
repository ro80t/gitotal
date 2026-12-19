import { env } from "void/env";
import { getProfile, type Profile } from "./profile";
import { HttpError } from "./providers";
import { isGithubLogin } from "./redirect";

export type LoadResult =
  | { status: 200; profile: Profile }
  | { status: 400 | 404 | 502 | 503; error: string };

const isGithubRateLimit = (e: unknown) =>
  e instanceof HttpError && e.host === "api.github.com" && (e.status === 403 || e.status === 429);

/** Shared by the page loader and the JSON API. GITHUB_TOKEN is optional. */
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
