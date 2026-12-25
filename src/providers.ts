import { z } from "zod";
import { providerSchema } from "./config";

/** Also validates profiles read back from the edge cache. */
export const accountStatsSchema = z.object({
  provider: z.enum(["github", ...providerSchema.options]),
  host: z.string(),
  username: z.string(),
  url: z.string(),
  name: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  repos: z.number(),
  /** null when the host has no such count (Bitbucket). */
  stars: z.number().nullable(),
  forks: z.number().nullable(),
  followers: z.number().nullable(),
  following: z.number().nullable(),
  createdAt: z.string().nullable(),
  /** Contributions in the last 365 days, as the host counts them; null when unavailable. */
  contributionsLastYear: z.number().nullable(),
  /** All-time contributions; only GitHub with a token exposes this. */
  contributionsAllTime: z.number().nullable(),
  /** Last year's contributions per UTC day ("YYYY-MM-DD" → count, empty days omitted). */
  contributionDays: z.record(z.string(), z.number()).nullable(),
});

export type AccountStats = z.infer<typeof accountStatsSchema>;
export type Provider = AccountStats["provider"];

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
const DAY_MS = 24 * 60 * 60 * 1000;
const YEAR_MS = 365 * DAY_MS;

// ponytail: repo pages are capped to stay inside the subrequest budget;
// stars of repos past the cap are not counted.
const GITHUB_REPO_PAGES = 3;
const LINKED_REPO_PAGES = 2;

// Field schemas for upstream JSON. Upstream hosts (self-hosted ones included) are untrusted, so a
// malformed field falls back to 0/null instead of failing the whole account.
const count = z.int().nonnegative().catch(0);
const optionalCount = z.int().nonnegative().nullable().catch(null);
const shortText = z
  .string()
  .min(1)
  .transform((s) => s.slice(0, 100))
  .nullable()
  .catch(null);
const date = z
  .string()
  .refine((s) => !Number.isNaN(Date.parse(s)))
  .transform((s) => s.slice(0, 40))
  .nullable()
  .catch(null);
const httpsUrlSchema = z
  .string()
  .max(2048)
  .refine((s) => URL.canParse(s) && new URL(s).protocol === "https:")
  .nullable()
  .catch(null);

/**
 * Only https URLs from upstream are rendered as links or images, which blocks `javascript:`,
 * `data:` and the like.
 *
 * @returns The URL unchanged, or null when it is not an https URL of at most 2048 characters.
 *
 * @example
 * httpsUrl("https://avatars.githubusercontent.com/u/1"); // → the same string
 * httpsUrl("javascript:alert(1)"); // → null
 */
export const httpsUrl = (value: unknown): string | null => httpsUrlSchema.parse(value);

const equalsIgnoringCase = (value: string, expected: string) =>
  value.toLowerCase() === expected.toLowerCase();

/**
 * Logs why a host refused us (rate limit, abuse detection, blocked UA …) so production logs show
 * the actual reason. Path only: query strings may carry user input and stay out of logs.
 * One object, because Workers Logs promotes a `message` key over the other arguments.
 */
async function logRejection(res: Response, target: URL) {
  const body = await readText(res, 4096).catch(() => "(body too large)");
  console.warn({
    message: `${target.host} ${res.status} ${target.pathname}`,
    body: body.slice(0, 500),
    contentType: res.headers.get("content-type"),
    server: res.headers.get("server"),
    rateLimitRemaining: res.headers.get("x-ratelimit-remaining"),
    rateLimitReset: res.headers.get("x-ratelimit-reset"),
    retryAfter: res.headers.get("retry-after"),
    requestId: res.headers.get("x-github-request-id"),
  });
}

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
    if (res.status === 403 || res.status === 429) await logRejection(res, target);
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

interface JsonOptions {
  headers?: Record<string, string>;
  maxBytes?: number;
  body?: string;
}

/** Fetches JSON and validates it with `schema`; null on 404 or when it does not match. */
async function getJson<S extends z.ZodType>(
  url: string,
  schema: S,
  { headers, maxBytes = MAX_JSON_BYTES, body }: JsonOptions = {},
): Promise<z.output<S> | null> {
  const res = await request(url, headers, body);
  if (!res) return null;

  const text = await readText(res, maxBytes);

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`${new URL(url).host} returned invalid JSON`);
  }

  const result = schema.safeParse(json);
  return result.success ? result.data : null;
}

/**
 * Fetches and JSON-parses a gitotal/config.json; null when it does not exist. Its shape is
 * validated by the zod schemas in config.ts, which give users readable error messages.
 */
export async function fetchConfigFile(url: string): Promise<unknown> {
  try {
    return await getJson(url, z.unknown(), { maxBytes: MAX_CONFIG_BYTES });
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

/**
 * Where each host serves gitotal/config.json from the `<user>/<user>` repository.
 * Path segments go through `enc()`, so they throw on "", "." and "..".
 *
 * @example
 * configUrl.gitea("codeberg.org", "me");
 * // → "https://codeberg.org/api/v1/repos/me/me/raw/gitotal/config.json"
 */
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
  stars: number;
  forks: number;
}

// Items are validated one by one so a single malformed repo doesn't discard the page.
const unknownList = z.array(z.unknown());

async function sumRepos(
  pages: number,
  pageSize: number,
  pageUrl: (page: number) => string,
  repoSchema: z.ZodType<RepoFields>,
  headers?: Record<string, string>,
): Promise<RepoTotals> {
  const totals = { repos: 0, stars: 0, forks: 0 };

  for (let page = 1; page <= pages; page++) {
    const list = await getJson(pageUrl(page), unknownList, { headers });
    if (!list) break;

    for (const item of list) {
      const repo = repoSchema.safeParse(item);
      if (!repo.success) continue;

      totals.repos++;
      if (repo.data.fork) continue;

      totals.stars += repo.data.stars;
      totals.forks += repo.data.forks;
    }

    if (list.length < pageSize) break;
  }

  return totals;
}

/** Contribution lookups are best-effort: a failure leaves the numbers null instead of hiding the account. */
const orNull = <T>(promise: Promise<T>): Promise<T | null> => promise.catch(() => null);

type Days = Record<string, number>;

interface Contributions {
  lastYear: number | null;
  allTime: number | null;
  days: Days | null;
}

const NO_CONTRIBUTIONS: Contributions = { lastYear: null, allTime: null, days: null };

const collectionSchema = z
  .object({
    contributionCalendar: z.object({
      totalContributions: optionalCount,
      weeks: unknownList.optional().catch(undefined),
    }),
  })
  .nullable()
  .catch(null);

const githubWeekSchema = z.object({ contributionDays: unknownList });
const githubDaySchema = z.object({ date: z.string(), contributionCount: count });

const graphqlSchema = z.object({
  data: z.object({ user: z.record(z.string(), collectionSchema) }),
});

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
    "query($login: String!) { user(login: $login) { lastYear: contributionsCollection { " +
    "contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } } }\n" +
    `${perYear} } }`;

  const json = await getJson("https://api.github.com/graphql", graphqlSchema, {
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({ query, variables: { login } }),
  });

  const user = json?.data.user ?? {};
  const total = (key: string) => user[key]?.contributionCalendar.totalContributions ?? null;

  const days = (user.lastYear?.contributionCalendar.weeks ?? [])
    .flatMap((week) => githubWeekSchema.safeParse(week).data?.contributionDays ?? [])
    .flatMap((item) => {
      const d = githubDaySchema.safeParse(item).data;
      return d ? [[Date.parse(d.date), d.contributionCount] as [number, number]] : [];
    });

  const yearly = years.map((y) => total(`y${y}`));
  return {
    lastYear: total("lastYear"),
    allTime: yearly.every((n) => n !== null) ? yearly.reduce((a, n) => a + (n ?? 0), 0) : null,
    days: lastYearDays(days),
  };
}

/** Without a token: the public contribution graph states "N contributions in the last year". */
async function githubContributionsPage(login: string): Promise<Contributions> {
  const res = await request(`https://github.com/users/${enc(login)}/contributions`, {
    accept: "text/html",
  });
  const html = res ? await readText(res, MAX_HTML_BYTES) : "";
  const match = /([\d,]+)\s+contributions?\s+in the last year/.exec(html);

  return {
    lastYear: match ? Number(match[1]!.replaceAll(",", "")) : null,
    allTime: null,
    days: lastYearDays(contributionGraphDays(html)),
  };
}

/**
 * Each graph cell is `<td data-date="YYYY-MM-DD" id="…">`, and its count is only in the matching
 * `<tool-tip for="…">N contributions on …</tool-tip>`.
 */
function contributionGraphDays(html: string): [number, number][] {
  const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];

  const dateById = new Map<string, string>();
  for (const [td] of html.matchAll(/<td\b[^>]*\bdata-date="[^"]*"[^>]*>/g)) {
    const id = attr(td, "id");
    const date = attr(td, "data-date");
    if (id && date) dateById.set(id, date);
  }

  const days: [number, number][] = [];
  for (const [, id, n] of html.matchAll(
    /<tool-tip\b[^>]*\bfor="([^"]*)"[^>]*>\s*([\d,]+) contributions? on/g,
  )) {
    const date = dateById.get(id!);
    if (date) days.push([Date.parse(date), Number(n!.replaceAll(",", ""))]);
  }
  return days;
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
  return (await orNull(githubContributionsPage(login))) ?? NO_CONTRIBUTIONS;
}

/**
 * Buckets `entries` into UTC days over the last 365 days. Empty days are dropped, and so are
 * future times, which only a hostile or misconfigured host would send.
 */
function lastYearDays(entries: Iterable<[time: number, count: number]>): Days {
  const now = Date.now();
  const days: Days = {};
  for (const [time, n] of entries) {
    if (!(time >= now - YEAR_MS && time <= now + DAY_MS) || n === 0) continue;
    const day = new Date(time).toISOString().slice(0, 10);
    days[day] = (days[day] ?? 0) + n;
  }
  return days;
}

const fromDays = (days: Days | null): Contributions => ({
  lastYear: days && Object.values(days).reduce((a, n) => a + n, 0),
  allTime: null,
  days,
});

/** GitLab's public profile calendar: { "YYYY-MM-DD": count } for the past year. */
const gitlabCalendarSchema = z.record(z.string(), count);

async function gitlabContributions(host: string, username: string): Promise<Days | null> {
  const calendar = await getJson(
    `https://${host}/users/${enc(username)}/calendar.json`,
    gitlabCalendarSchema,
  );
  if (!calendar) return null;

  return lastYearDays(Object.entries(calendar).map(([day, n]) => [Date.parse(day), n]));
}

/** Gitea/Forgejo heatmap: [{ timestamp (seconds), contributions }]. */
const heatmapEntrySchema = z.object({ timestamp: count, contributions: count });

async function giteaContributions(host: string, username: string): Promise<Days | null> {
  const heatmap = await getJson(
    `https://${host}/api/v1/users/${enc(username)}/heatmap`,
    unknownList,
  );
  if (!heatmap) return null;

  return lastYearDays(
    heatmap.flatMap((item) => {
      const e = heatmapEntrySchema.safeParse(item);
      return e.success ? [[e.data.timestamp * 1000, e.data.contributions] as [number, number]] : [];
    }),
  );
}

const githubUserSchema = z.object({
  login: z.string(),
  name: shortText,
  avatar_url: httpsUrlSchema,
  public_repos: count,
  followers: optionalCount,
  following: optionalCount,
  created_at: date,
});

const githubRepoSchema = z
  .object({ fork: z.boolean().catch(false), stargazers_count: count, forks_count: count })
  .transform((r) => ({ fork: r.fork, stars: r.stargazers_count, forks: r.forks_count }));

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

  const user = await getJson(`https://api.github.com/users/${enc(username)}`, githubUserSchema, {
    headers,
  });
  if (!user) return null;
  const login = user.login;

  const createdAt = user.created_at;

  const [{ stars, forks }, contributions] = await Promise.all([
    sumRepos(
      GITHUB_REPO_PAGES,
      100,
      (p) => `https://api.github.com/users/${enc(login)}/repos?type=owner&per_page=100&page=${p}`,
      githubRepoSchema,
      headers,
    ),
    githubContributions(login, createdAt, headers),
  ]);

  return {
    provider: "github",
    host: "github.com",
    username: login,
    url: `https://github.com/${enc(login)}`,
    name: user.name,
    avatarUrl: user.avatar_url,
    repos: user.public_repos,
    stars,
    forks,
    followers: user.followers,
    following: user.following,
    createdAt,
    contributionsLastYear: contributions.lastYear,
    contributionsAllTime: contributions.allTime,
    contributionDays: contributions.days,
  };
}

const gitlabUserSchema = z.object({
  id: z.int(),
  username: z.string(),
  name: shortText,
  avatar_url: httpsUrlSchema,
});

const gitlabRepoSchema = z
  // .optional() is required: zod v4 treats a bare z.unknown() key as mandatory,
  // and anonymous responses omit forked_from_project, which rejected every project.
  .object({ forked_from_project: z.unknown().optional(), star_count: count, forks_count: count })
  .transform((r) => ({
    fork: r.forked_from_project != null,
    stars: r.star_count,
    forks: r.forks_count,
  }));

/**
 * GitLab stats (gitlab.com or a self-hosted instance). The returned user must match `username`,
 * ignoring case.
 *
 * @param host - Public hostname, already validated by the config schema.
 * @returns null when the user does not exist.
 * @throws HttpError on non-2xx responses or cross-origin redirects.
 *
 * @example
 * await fetchGitlab("gitlab.example.com", "me");
 */
export async function fetchGitlab(host: string, username: string): Promise<AccountStats | null> {
  const users = await getJson(
    `https://${host}/api/v4/users?username=${enc(username)}`,
    unknownList,
  );
  const user = users
    ?.map((u) => gitlabUserSchema.safeParse(u).data)
    .find((u) => u && equalsIgnoringCase(u.username, username));
  if (!user) return null;

  // ponytail: anonymous GitLab responses omit forked_from_project, so forks count as originals here.
  const [totals, days] = await Promise.all([
    sumRepos(
      LINKED_REPO_PAGES,
      100,
      (p) => `https://${host}/api/v4/users/${enc(user.id)}/projects?per_page=100&page=${p}`,
      gitlabRepoSchema,
    ),
    orNull(gitlabContributions(host, username)),
  ]);
  const contributions = fromDays(days);

  return {
    provider: "gitlab",
    host,
    username,
    url: `https://${host}/${enc(username)}`,
    name: user.name,
    avatarUrl: user.avatar_url,
    ...totals,
    followers: null,
    following: null,
    createdAt: null,
    contributionsLastYear: contributions.lastYear,
    contributionsAllTime: null,
    contributionDays: contributions.days,
  };
}

const giteaUserSchema = z.object({
  login: z.string(),
  full_name: shortText,
  avatar_url: httpsUrlSchema,
  followers_count: optionalCount,
  following_count: optionalCount,
  created: date,
});

const giteaRepoSchema = z
  .object({ fork: z.boolean().catch(false), stars_count: count, forks_count: count })
  .transform((r) => ({ fork: r.fork, stars: r.stars_count, forks: r.forks_count }));

/** Gitea, Forgejo and Codeberg share the same API. */
export async function fetchGitea(
  provider: "gitea" | "forgejo" | "codeberg",
  host: string,
  username: string,
): Promise<AccountStats | null> {
  const user = await getJson(`https://${host}/api/v1/users/${enc(username)}`, giteaUserSchema);
  if (!user || !equalsIgnoringCase(user.login, username)) return null;

  const [totals, days] = await Promise.all([
    sumRepos(
      LINKED_REPO_PAGES,
      50,
      (p) => `https://${host}/api/v1/users/${enc(username)}/repos?limit=50&page=${p}`,
      giteaRepoSchema,
    ),
    orNull(giteaContributions(host, username)),
  ]);
  const contributions = fromDays(days);

  return {
    provider,
    host,
    username,
    url: `https://${host}/${enc(username)}`,
    name: user.full_name,
    avatarUrl: user.avatar_url,
    ...totals,
    followers: user.followers_count,
    following: user.following_count,
    createdAt: user.created,
    contributionsLastYear: contributions.lastYear,
    contributionsAllTime: null,
    contributionDays: contributions.days,
  };
}

const bitbucketWorkspaceSchema = z.object({
  slug: z.string(),
  name: shortText,
  created_on: date,
  links: z
    .object({ avatar: z.object({ href: httpsUrlSchema }) })
    .nullable()
    .catch(null),
});

const bitbucketPageSchema = z.object({ size: count });

/** bitbucket.org workspace. Bitbucket has no stars, followers or contribution counts. */
export async function fetchBitbucket(workspace: string): Promise<AccountStats | null> {
  const api = "https://api.bitbucket.org/2.0";

  const ws = await getJson(`${api}/workspaces/${enc(workspace)}`, bitbucketWorkspaceSchema);
  if (!ws || !equalsIgnoringCase(ws.slug, workspace)) return null;

  // pagelen=0 returns only the total, which anonymously counts public repositories.
  const page = await getJson(
    `${api}/repositories/${enc(workspace)}?pagelen=0`,
    bitbucketPageSchema,
  );

  return {
    provider: "bitbucket",
    host: "bitbucket.org",
    username: workspace,
    url: `https://bitbucket.org/${enc(workspace)}`,
    name: ws.name,
    avatarUrl: ws.links?.avatar.href ?? null,
    repos: page?.size ?? 0,
    stars: null,
    forks: null,
    followers: null,
    following: null,
    createdAt: ws.created_on,
    contributionsLastYear: null,
    contributionsAllTime: null,
    contributionDays: null,
  };
}
