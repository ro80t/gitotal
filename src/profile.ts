import { waitUntil } from "void";
import { SITE_URL } from "./site";
import {
  allowsGithubUser,
  parseGithubConfig,
  parseLinkedConfig,
  type LinkedAccountRef,
} from "./config";
import {
  configUrl,
  fetchConfigFile,
  fetchGitea,
  fetchGithub,
  fetchGitlab,
  fetchBitbucket,
  type AccountStats,
} from "./providers";

export interface RejectedAccount extends LinkedAccountRef {
  reason: string;
}

export interface Profile {
  username: string;
  accounts: AccountStats[];
  rejected: RejectedAccount[];
  configError: string | null;
  totals: {
    accounts: number;
    repos: number;
    stars: number;
    forks: number;
    followers: number;
    /** Sum over accounts whose host exposes it. */
    contributionsLastYear: number;
    /** GitHub only (needs GITHUB_TOKEN); other hosts expose no all-time count. */
    contributionsAllTime: number | null;
  };
  fetchedAt: string;
}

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

  const hit = await cache?.match(key);
  if (hit) return ((await hit.json()) as { profile: Profile | null }).profile;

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
