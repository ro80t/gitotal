import { waitUntil } from "void";
import { z } from "zod";
import { SITE_URL } from "./site";
import {
  allowsGithubUser,
  parseGithubConfig,
  parseLinkedConfig,
  providerSchema,
  type LinkedAccountRef,
} from "./config";
import {
  accountStatsSchema,
  configUrl,
  fetchConfigFile,
  fetchGitea,
  fetchGithub,
  fetchGitlab,
  fetchBitbucket,
  type AccountStats,
} from "./providers";

const rejectedAccountSchema = z.object({
  type: providerSchema,
  host: z.string(),
  username: z.string(),
  reason: z.string(),
});

export type RejectedAccount = z.infer<typeof rejectedAccountSchema>;

const profileSchema = z.object({
  username: z.string(),
  accounts: z.array(accountStatsSchema),
  rejected: z.array(rejectedAccountSchema),
  configError: z.string().nullable(),
  totals: z.object({
    accounts: z.number(),
    repos: z.number(),
    stars: z.number(),
    forks: z.number(),
    followers: z.number(),
    /** Sum over accounts whose host exposes it. */
    contributionsLastYear: z.number(),
    /** GitHub only (needs GITHUB_TOKEN); other hosts expose no all-time count. */
    contributionsAllTime: z.number().nullable(),
  }),
  fetchedAt: z.string(),
});

export type Profile = z.infer<typeof profileSchema>;

const cachedProfileSchema = z.object({ profile: profileSchema.nullable() });

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function resolveLinked(
  ref: LinkedAccountRef,
  githubLogin: string,
): Promise<AccountStats | RejectedAccount> {
  try {
    const url =
      ref.type === "gitlab"
        ? configUrl.gitlab(ref.host, ref.username)
        : ref.type === "bitbucket"
          ? configUrl.bitbucket(ref.username)
          : configUrl.gitea(ref.host, ref.username);

    const raw = await fetchConfigFile(url);
    if (raw === null) {
      return { ...ref, reason: `${ref.username}/${ref.username} has no gitotal/config.json` };
    }

    if (!allowsGithubUser(parseLinkedConfig(raw), githubLogin)) {
      return {
        ...ref,
        reason: `its gitotal/config.json does not name github user "${githubLogin}"`,
      };
    }

    const stats =
      ref.type === "gitlab"
        ? await fetchGitlab(ref.host, ref.username)
        : ref.type === "bitbucket"
          ? await fetchBitbucket(ref.username)
          : await fetchGitea(ref.type, ref.host, ref.username);

    return stats ?? { ...ref, reason: "user not found" };
  } catch (e) {
    return { ...ref, reason: message(e) };
  }
}

/** Builds the profile for a GitHub user; null when the user does not exist. */
export async function buildProfile(
  username: string,
  githubToken?: string,
): Promise<Profile | null> {
  const github = await fetchGithub(username, githubToken);
  if (!github) return null;

  let refs: LinkedAccountRef[] = [];
  let configError: string | null = null;

  try {
    const raw = await fetchConfigFile(configUrl.github(github.username));
    if (raw !== null) refs = parseGithubConfig(raw).accounts;
  } catch (e) {
    configError = message(e);
  }

  const resolved = await Promise.all(refs.map((ref) => resolveLinked(ref, github.username)));
  const accounts = [github, ...resolved.filter((r): r is AccountStats => !("reason" in r))];
  const rejected = resolved.filter((r): r is RejectedAccount => "reason" in r);

  const sum = (pick: (a: AccountStats) => number | null) =>
    accounts.reduce((n, a) => n + (pick(a) ?? 0), 0);

  return {
    username: github.username,
    accounts,
    rejected,
    configError,
    totals: {
      accounts: accounts.length,
      repos: sum((a) => a.repos),
      stars: sum((a) => a.stars),
      forks: sum((a) => a.forks),
      followers: sum((a) => a.followers),
      contributionsLastYear: sum((a) => a.contributionsLastYear),
      contributionsAllTime: github.contributionsAllTime,
    },
    fetchedAt: new Date().toISOString(),
  };
}

const FOUND_TTL = 60 * 60;
const MISSING_TTL = 10 * 60;

// Cloudflare's per-colo Cache API: free, no D1/KV.
// Absent in Node (tests), where getProfile just calls through.
const edgeCache = () => (globalThis as { caches?: { default?: Cache } }).caches?.default;

/** buildProfile behind the Cache API. Upstream errors are thrown and never cached. */
export async function getProfile(username: string, githubToken?: string): Promise<Profile | null> {
  const cache = edgeCache();
  // Keyed by build, so a deploy never serves profiles cached in an older shape.
  const key = new Request(`${SITE_URL}/__cache/profile/${__BUILD_ID__}/${username.toLowerCase()}`);

  // A cached entry that no longer matches the schema is treated as a miss and rebuilt.
  const hit = await cache?.match(key);
  const cached = hit && cachedProfileSchema.safeParse(await hit.json().catch(() => null));
  if (cached?.success) return cached.data.profile;

  const profile = await buildProfile(username, githubToken);

  if (cache) {
    const ttl = profile ? FOUND_TTL : MISSING_TTL;

    const res = Response.json(
      { profile },
      { headers: { "cache-control": `public, max-age=${ttl}` } },
    );
    waitUntil(cache.put(key, res));
  }

  return profile;
}
