import { env } from "void/env";
import { getProfile, type Profile } from "./profile";
import { isGithubLogin } from "./redirect";

export type LoadResult =
  | { status: 200; profile: Profile }
  | { status: 400 | 404 | 502; error: string };

/** Shared by the page loader and the JSON API. */
export async function loadProfile(username: string): Promise<LoadResult> {
  if (!isGithubLogin(username)) return { status: 400, error: "Invalid GitHub username" };

  try {
    const profile = await getProfile(username, env.GITHUB_TOKEN);

    return profile
      ? { status: 200, profile }
      : { status: 404, error: `GitHub user "${username}" was not found` };
  } catch (e) {
    console.error(e);
    return { status: 502, error: "Could not reach GitHub. Please try again later." };
  }
}
