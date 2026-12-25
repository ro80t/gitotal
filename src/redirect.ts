// First path segments owned by the site. Everything else at /:name is treated as a GitHub username.
const RESERVED = new Set(["u", "api", "card", "schema", "privacy", "terms"]);

export const GITHUB_LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;

/**
 * GitHub's username rules: alphanumerics and hyphens, at most 39 characters, not starting with
 * a hyphen.
 *
 * @example
 * isGithubLogin("ro80t"); // → true
 * isGithubLogin("-bad"); // → false
 */
export const isGithubLogin = (name: string) => GITHUB_LOGIN.test(name);

/** `/ro80t` → `/u/ro80t`; null when the path is not a bare username. */
export function redirectTarget(path: string): string | null {
  const name = /^\/([^/]+)\/?$/.exec(path)?.[1];

  if (!name || RESERVED.has(name.toLowerCase()) || !isGithubLogin(name)) return null;

  return `/u/${name}`;
}
