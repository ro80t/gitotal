import type { LinkedAccountRef } from "./config";

export type Provider = "github" | LinkedAccountRef["type"];

export interface AccountStats {
  provider: Provider;
  host: string;
  username: string;
  url: string;
  name: string | null;
  avatarUrl: string | null;
  repos: number;
  stars: number;
  forks: number;
  followers: number | null;
  following: number | null;
  createdAt: string | null;
}

const USER_AGENT = "gitotal (+https://gitotal.com)";

// ponytail: repo pages are capped to stay inside the subrequest budget;
// stars of repos past the cap are not counted.
const GITHUB_REPO_PAGES = 3;
const LINKED_REPO_PAGES = 2;

async function request(
  url: string,
  headers: Record<string, string> = {},
): Promise<Response | null> {
  const res = await fetch(url, {
    headers: { "user-agent": USER_AGENT, accept: "application/json", ...headers },
    redirect: "follow",
    signal: AbortSignal.timeout(8000),
  });

  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${new URL(url).host} responded with ${res.status}`);
  return res;
}

async function getJson<T>(url: string, headers?: Record<string, string>): Promise<T | null> {
  const res = await request(url, headers);
  return res ? ((await res.json()) as T) : null;
}

/** Fetches and JSON-parses a config file; null when it does not exist. */
export async function fetchConfigFile(url: string): Promise<unknown> {
  const res = await request(url);
  if (!res) return null;

  const text = await res.text();

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error("config.json is not valid JSON");
  }
}

/**
 * Encodes one URL path segment. Values from config files and from upstream APIs (which a
 * self-hosted instance controls) pass through here, so "." and ".." are refused: they would
 * survive encodeURIComponent and be resolved as dot segments.
 */
export function enc(value: string | number): string {
  const s = String(value);

  if (s === "" || s === "." || s === "..") throw new Error(`invalid path segment "${s}"`);
  return encodeURIComponent(s);
}

/** Only https URLs from upstream are rendered as links/images (blocks javascript:, data: …). */
export function httpsUrl(value: unknown): string | null {
  if (typeof value !== "string" || !URL.canParse(value)) return null;

  return new URL(value).protocol === "https:" ? value : null;
}

export const configUrl = {
  github: (user: string) =>
    `https://raw.githubusercontent.com/${enc(user)}/${enc(user)}/HEAD/gitotal/config.json`,
  gitlab: (host: string, user: string) =>
    `https://${host}/api/v4/projects/${encodeURIComponent(`${enc(user)}/${enc(user)}`)}` +
    "/repository/files/gitotal%2Fconfig.json/raw",
  gitea: (host: string, user: string) =>
    `https://${host}/api/v1/repos/${enc(user)}/${enc(user)}/raw/gitotal/config.json`,
};

async function sumPages<R>(
  pages: number,
  pageSize: number,
  url: (page: number) => string,
  add: (repo: R) => void,
  headers?: Record<string, string>,
): Promise<number> {
  let count = 0;

  for (let page = 1; page <= pages; page++) {
    const repos = (await getJson<R[]>(url(page), headers)) ?? [];
    repos.forEach(add);
    count += repos.length;

    if (repos.length < pageSize) break;
  }

  return count;
}

interface GithubUser {
  login: string;
  name: string | null;
  avatar_url: string;
  public_repos: number;
  followers: number;
  following: number;
  created_at: string;
}

interface GithubRepo {
  fork: boolean;
  stargazers_count: number;
  forks_count: number;
}

export async function fetchGithub(username: string, token?: string): Promise<AccountStats | null> {
  const headers: Record<string, string> = { "x-github-api-version": "2022-11-28" };
  if (token) headers.authorization = `Bearer ${token}`;

  const user = await getJson<GithubUser>(`https://api.github.com/users/${enc(username)}`, headers);
  if (!user) return null;

  let stars = 0;
  let forks = 0;

  await sumPages<GithubRepo>(
    GITHUB_REPO_PAGES,
    100,
    (p) =>
      `https://api.github.com/users/${enc(user.login)}/repos?type=owner&per_page=100&page=${p}`,
    (r) => {
      if (r.fork) return;
      stars += r.stargazers_count;
      forks += r.forks_count;
    },
    headers,
  );

  return {
    provider: "github",
    host: "github.com",
    username: user.login,
    url: `https://github.com/${enc(user.login)}`,
    name: user.name,
    avatarUrl: httpsUrl(user.avatar_url),
    repos: user.public_repos,
    stars,
    forks,
    followers: user.followers,
    following: user.following,
    createdAt: user.created_at,
  };
}

interface GitlabUser {
  id: number;
  username: string;
  name: string;
  avatar_url: string | null;
}

interface GitlabProject {
  star_count: number;
  forks_count: number;
  forked_from_project?: unknown;
}

export async function fetchGitlab(host: string, username: string): Promise<AccountStats | null> {
  const [user] =
    (await getJson<GitlabUser[]>(`https://${host}/api/v4/users?username=${enc(username)}`)) ?? [];
  if (!user) return null;

  let stars = 0;
  let forks = 0;

  const repos = await sumPages<GitlabProject>(
    LINKED_REPO_PAGES,
    100,
    (p) => `https://${host}/api/v4/users/${enc(user.id)}/projects?per_page=100&page=${p}`,
    (r) => {
      if (r.forked_from_project) return;
      stars += r.star_count;
      forks += r.forks_count;
    },
  );

  return {
    provider: "gitlab",
    host,
    username: user.username,
    url: `https://${host}/${enc(user.username)}`,
    name: user.name || null,
    avatarUrl: httpsUrl(user.avatar_url),
    repos,
    stars,
    forks,
    followers: null,
    following: null,
    createdAt: null,
  };
}

interface GiteaUser {
  login: string;
  full_name: string;
  avatar_url: string;
  followers_count: number;
  following_count: number;
  created: string;
}

interface GiteaRepo {
  fork: boolean;
  stars_count: number;
  forks_count: number;
}

/** Gitea and Forgejo share the same API. */
export async function fetchGitea(
  provider: "gitea" | "forgejo",
  host: string,
  username: string,
): Promise<AccountStats | null> {
  const user = await getJson<GiteaUser>(`https://${host}/api/v1/users/${enc(username)}`);
  if (!user) return null;

  let stars = 0;
  let forks = 0;

  const repos = await sumPages<GiteaRepo>(
    LINKED_REPO_PAGES,
    50,
    (p) => `https://${host}/api/v1/users/${enc(user.login)}/repos?limit=50&page=${p}`,
    (r) => {
      if (r.fork) return;
      stars += r.stars_count;
      forks += r.forks_count;
    },
  );

  return {
    provider,
    host,
    username: user.login,
    url: `https://${host}/${enc(user.login)}`,
    name: user.full_name || null,
    avatarUrl: httpsUrl(user.avatar_url),
    repos,
    stars,
    forks,
    followers: user.followers_count,
    following: user.following_count,
    createdAt: user.created,
  };
}
