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
  /** null when the host has no such count (Bitbucket). */
  stars: number | null;
  forks: number | null;
  followers: number | null;
  following: number | null;
  createdAt: string | null;
  /** Contributions in the last 365 days, as the host counts them; null when unavailable. */
  contributionsLastYear: number | null;
  /** All-time contributions; only GitHub with a token exposes this. */
  contributionsAllTime: number | null;
}

/** A non-2xx, non-404 upstream response, or a redirect gitotal refused to follow. */
export class HttpError extends Error {
  constructor(
    readonly host: string,
    readonly status: number,
  ) {
    super(`${host} responded with ${status}`);
  }
}

const USER_AGENT = "gitotal (+https://gitotal.com)";
const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 3;
const MAX_JSON_BYTES = 2 * 1024 * 1024;
const MAX_CONFIG_BYTES = 64 * 1024;
const MAX_HTML_BYTES = 1024 * 1024;
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

// ponytail: repo pages are capped to stay inside the subrequest budget;
// stars of repos past the cap are not counted.
const GITHUB_REPO_PAGES = 3;
const LINKED_REPO_PAGES = 2;

type Json = Record<string, unknown>;

const isRecord = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

const count = (value: unknown) => (isCount(value) ? value : 0);
const optionalCount = (value: unknown) => (isCount(value) ? value : null);

const shortText = (value: unknown, maxLength = 100) =>
  typeof value === "string" && value ? value.slice(0, maxLength) : null;

const date = (value: unknown) =>
  typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value.slice(0, 40) : null;

const sameName = (value: unknown, expected: string): value is string =>
  typeof value === "string" && value.toLowerCase() === expected.toLowerCase();

/**
 * GET with a timeout; null on 404. Redirects are followed only within the same origin, so a
 * self-hosted instance can't bounce gitotal (or GitHub's Authorization header) to another server.
 */
async function request(
  url: string,
  headers: Record<string, string> = {},
  body?: string,
): Promise<Response | null> {
  let target = new URL(url);

  for (let hop = 0; ; hop++) {
    const res = await fetch(target, {
      method: body === undefined ? "GET" : "POST",
      body,
      headers: { "user-agent": USER_AGENT, accept: "application/json", ...headers },
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      await res.body?.cancel();
      const next = new URL(location, target);
      if (next.origin !== target.origin || hop >= MAX_REDIRECTS) {
        throw new HttpError(target.host, res.status);
      }
      target = next;
      continue;
    }

    if (res.status === 404) return null;
    if (!res.ok) throw new HttpError(target.host, res.status);

    return res;
  }
}

/** Reads the body, aborting once it exceeds maxBytes so a hostile host can't exhaust memory. */
async function readText(res: Response, maxBytes: number): Promise<string> {
  const host = new URL(res.url || "https://unknown").host;
  const tooLarge = () => new Error(`${host} sent more than ${maxBytes} bytes`);

  if (Number(res.headers.get("content-length")) > maxBytes) throw tooLarge();

  const reader = res.body?.getReader();
  if (!reader) return "";

  const chunks: Uint8Array[] = [];
  let size = 0;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;

    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }

  return new Blob(chunks as BlobPart[]).text();
}

async function getJson(
  url: string,
  headers?: Record<string, string>,
  maxBytes = MAX_JSON_BYTES,
  body?: string,
): Promise<unknown> {
  const res = await request(url, headers, body);
  if (!res) return null;

  const text = await readText(res, maxBytes);

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error(`${new URL(url).host} returned invalid JSON`);
  }
}

/** Fetches and JSON-parses a gitotal/config.json; null when it does not exist. */
export async function fetchConfigFile(url: string): Promise<unknown> {
  try {
    return await getJson(url, undefined, MAX_CONFIG_BYTES);
  } catch (e) {
    if (e instanceof Error && e.message.endsWith("invalid JSON")) {
      throw new Error("config.json is not valid JSON");
    }
    throw e;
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
  if (typeof value !== "string" || value.length > 2048 || !URL.canParse(value)) return null;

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
  bitbucket: (workspace: string) =>
    `https://api.bitbucket.org/2.0/repositories/${enc(workspace)}/${enc(workspace)}` +
    "/src/HEAD/gitotal/config.json",
};

interface RepoTotals {
  repos: number;
  stars: number;
  forks: number;
}

interface RepoFields {
  fork: boolean;
  stars: unknown;
  forks: unknown;
}

async function sumRepos(
  pages: number,
  pageSize: number,
  pageUrl: (page: number) => string,
  read: (repo: Json) => RepoFields,
  headers?: Record<string, string>,
): Promise<RepoTotals> {
  const totals = { repos: 0, stars: 0, forks: 0 };

  for (let page = 1; page <= pages; page++) {
    const list = await getJson(pageUrl(page), headers);
    if (!Array.isArray(list)) break;

    for (const item of list) {
      if (!isRecord(item)) continue;

      totals.repos++;
      const repo = read(item);
      if (repo.fork) continue;

      totals.stars += count(repo.stars);
      totals.forks += count(repo.forks);
    }

    if (list.length < pageSize) break;
  }

  return totals;
}

/** Contribution lookups are best-effort: a failure leaves the numbers null instead of hiding the account. */
const orNull = <T>(promise: Promise<T>): Promise<T | null> => promise.catch(() => null);

interface Contributions {
  lastYear: number | null;
  allTime: number | null;
}

/**
 * One GraphQL request: the last-year calendar plus one aliased collection per calendar year since
 * the account was created, summed into an all-time total. GraphQL always needs a token.
 */
async function githubContributionsGraphql(
  login: string,
  createdAt: string | null,
  headers: Record<string, string>,
): Promise<Contributions> {
  const firstYear = createdAt ? new Date(createdAt).getUTCFullYear() : new Date().getUTCFullYear();
  const years: number[] = [];
  for (let y = firstYear; y <= new Date().getUTCFullYear(); y++) years.push(y);

  const perYear = years
    .map(
      (y) =>
        `y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${y}-12-31T23:59:59Z") ` +
        "{ contributionCalendar { totalContributions } }",
    )
    .join("\n");
  const query =
    "query($login: String!) { user(login: $login) { " +
    `lastYear: contributionsCollection { contributionCalendar { totalContributions } }\n${perYear} } }`;

  const json = await getJson(
    "https://api.github.com/graphql",
    { ...headers, "content-type": "application/json" },
    MAX_JSON_BYTES,
    JSON.stringify({ query, variables: { login } }),
  );

  const user =
    isRecord(json) && isRecord(json.data) && isRecord(json.data.user) ? json.data.user : {};
  const total = (key: string) => {
    const collection = user[key];
    if (!isRecord(collection) || !isRecord(collection.contributionCalendar)) return null;
    return optionalCount(collection.contributionCalendar.totalContributions);
  };

  const yearly = years.map((y) => total(`y${y}`));
  return {
    lastYear: total("lastYear"),
    allTime: yearly.every((n) => n !== null) ? yearly.reduce((a, n) => a + (n ?? 0), 0) : null,
  };
}

/** Without a token: the public contribution graph states "N contributions in the last year". */
async function githubContributionsPage(login: string): Promise<Contributions> {
  const res = await request(`https://github.com/users/${enc(login)}/contributions`, {
    accept: "text/html",
  });
  const html = res ? await readText(res, MAX_HTML_BYTES) : "";
  const match = /([\d,]+)\s+contributions?\s+in the last year/.exec(html);

  return { lastYear: match ? Number(match[1]!.replaceAll(",", "")) : null, allTime: null };
}

async function githubContributions(
  login: string,
  createdAt: string | null,
  headers: Record<string, string>,
): Promise<Contributions> {
  if (headers.authorization) {
    const viaGraphql = await orNull(githubContributionsGraphql(login, createdAt, headers));
    if (viaGraphql?.lastYear != null) return viaGraphql;
  }
  return (await orNull(githubContributionsPage(login))) ?? { lastYear: null, allTime: null };
}

/** Sums `entries` whose time falls within the last 365 days. */
function sumLastYear(entries: Iterable<[time: number, count: unknown]>): number {
  const since = Date.now() - YEAR_MS;
  let total = 0;
  for (const [time, n] of entries) if (time >= since) total += count(n);
  return total;
}

/** GitLab's public profile calendar: { "YYYY-MM-DD": count } for the past year. */
async function gitlabContributions(host: string, username: string): Promise<number | null> {
  const calendar = await getJson(`https://${host}/users/${enc(username)}/calendar.json`);
  if (!isRecord(calendar)) return null;

  return sumLastYear(Object.entries(calendar).map(([day, n]) => [Date.parse(day), n]));
}

/** Gitea/Forgejo heatmap: [{ timestamp (seconds), contributions }]. */
async function giteaContributions(host: string, username: string): Promise<number | null> {
  const heatmap = await getJson(`https://${host}/api/v1/users/${enc(username)}/heatmap`);
  if (!Array.isArray(heatmap)) return null;

  return sumLastYear(
    heatmap.filter(isRecord).map((e) => [count(e.timestamp) * 1000, e.contributions]),
  );
}

/** GitHub stats; works with or without a token, and falls back to anonymous if the token is rejected. */
export async function fetchGithub(username: string, token?: string): Promise<AccountStats | null> {
  try {
    return await fetchGithubAs(username, token);
  } catch (e) {
    const tokenRejected = token && e instanceof HttpError && e.status === 401;
    if (!tokenRejected) throw e;

    console.warn("GITHUB_TOKEN was rejected by GitHub; continuing without it");
    return fetchGithubAs(username);
  }
}

async function fetchGithubAs(username: string, token?: string): Promise<AccountStats | null> {
  const headers: Record<string, string> = { "x-github-api-version": "2022-11-28" };
  if (token) headers.authorization = `Bearer ${token}`;

  const user = await getJson(`https://api.github.com/users/${enc(username)}`, headers);
  if (!isRecord(user) || typeof user.login !== "string") return null;
  const login = user.login;

  const createdAt = date(user.created_at);

  const [{ stars, forks }, contributions] = await Promise.all([
    sumRepos(
      GITHUB_REPO_PAGES,
      100,
      (p) => `https://api.github.com/users/${enc(login)}/repos?type=owner&per_page=100&page=${p}`,
      (r) => ({ fork: r.fork === true, stars: r.stargazers_count, forks: r.forks_count }),
      headers,
    ),
    githubContributions(login, createdAt, headers),
  ]);

  return {
    provider: "github",
    host: "github.com",
    username: login,
    url: `https://github.com/${enc(login)}`,
    name: shortText(user.name),
    avatarUrl: httpsUrl(user.avatar_url),
    repos: count(user.public_repos),
    stars,
    forks,
    followers: optionalCount(user.followers),
    following: optionalCount(user.following),
    createdAt,
    contributionsLastYear: contributions.lastYear,
    contributionsAllTime: contributions.allTime,
  };
}

export async function fetchGitlab(host: string, username: string): Promise<AccountStats | null> {
  const users = await getJson(`https://${host}/api/v4/users?username=${enc(username)}`);
  const user = Array.isArray(users)
    ? users.find((u): u is Json => isRecord(u) && sameName(u.username, username))
    : undefined;
  if (!user || !Number.isSafeInteger(user.id)) return null;

  // ponytail: anonymous GitLab responses omit forked_from_project, so forks count as originals here.
  const [totals, contributionsLastYear] = await Promise.all([
    sumRepos(
      LINKED_REPO_PAGES,
      100,
      (p) =>
        `https://${host}/api/v4/users/${enc(user.id as number)}/projects?per_page=100&page=${p}`,
      (r) => ({ fork: r.forked_from_project != null, stars: r.star_count, forks: r.forks_count }),
    ),
    orNull(gitlabContributions(host, username)),
  ]);

  return {
    provider: "gitlab",
    host,
    username,
    url: `https://${host}/${enc(username)}`,
    name: shortText(user.name),
    avatarUrl: httpsUrl(user.avatar_url),
    ...totals,
    followers: null,
    following: null,
    createdAt: null,
    contributionsLastYear,
    contributionsAllTime: null,
  };
}

/** Gitea and Forgejo (e.g. Codeberg) share the same API. */
export async function fetchGitea(
  provider: "gitea" | "forgejo",
  host: string,
  username: string,
): Promise<AccountStats | null> {
  const user = await getJson(`https://${host}/api/v1/users/${enc(username)}`);
  if (!isRecord(user) || !sameName(user.login, username)) return null;

  const [totals, contributionsLastYear] = await Promise.all([
    sumRepos(
      LINKED_REPO_PAGES,
      50,
      (p) => `https://${host}/api/v1/users/${enc(username)}/repos?limit=50&page=${p}`,
      (r) => ({ fork: r.fork === true, stars: r.stars_count, forks: r.forks_count }),
    ),
    orNull(giteaContributions(host, username)),
  ]);

  return {
    provider,
    host,
    username,
    url: `https://${host}/${enc(username)}`,
    name: shortText(user.full_name),
    avatarUrl: httpsUrl(user.avatar_url),
    ...totals,
    followers: optionalCount(user.followers_count),
    following: optionalCount(user.following_count),
    createdAt: date(user.created),
    contributionsLastYear,
    contributionsAllTime: null,
  };
}

/** bitbucket.org workspace. Bitbucket has no stars, followers or contribution counts. */
export async function fetchBitbucket(workspace: string): Promise<AccountStats | null> {
  const api = "https://api.bitbucket.org/2.0";

  const ws = await getJson(`${api}/workspaces/${enc(workspace)}`);
  if (!isRecord(ws) || !sameName(ws.slug, workspace)) return null;

  // pagelen=0 returns only the total, which anonymously counts public repositories.
  const page = await getJson(`${api}/repositories/${enc(workspace)}?pagelen=0`);
  const links = isRecord(ws.links) && isRecord(ws.links.avatar) ? ws.links.avatar : {};

  return {
    provider: "bitbucket",
    host: "bitbucket.org",
    username: workspace,
    url: `https://bitbucket.org/${enc(workspace)}`,
    name: shortText(ws.name),
    avatarUrl: httpsUrl(links.href),
    repos: isRecord(page) ? count(page.size) : 0,
    stars: null,
    forks: null,
    followers: null,
    following: null,
    createdAt: date(ws.created_on),
    contributionsLastYear: null,
    contributionsAllTime: null,
  };
}
