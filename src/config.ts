// The two gitotal/config.json formats. These zod schemas validate configs at runtime and
// generate the JSON Schemas published at /schema/github.json and /schema/linked.json.
import { z } from "zod";
import { GITHUB_LOGIN } from "./redirect";
import { SITE_URL } from "./site";

// ponytail: cap keeps one request under the Workers free-plan limit of 50 subrequests:
// GitHub needs up to 7, each linked account up to 5 (config, user, 2 repo pages, contributions).
export const MAX_ACCOUNTS = 8;

export const providerSchema = z.enum(["gitlab", "gitea", "forgejo", "codeberg", "bitbucket"], {
  error: 'type must be "gitlab", "gitea", "forgejo", "codeberg" or "bitbucket"',
});
export type LinkedProvider = z.infer<typeof providerSchema>;

export const DEFAULT_HOSTS: Record<LinkedProvider, string> = {
  gitlab: "gitlab.com",
  gitea: "gitea.com",
  forgejo: "codeberg.org",
  codeberg: "codeberg.org",
  bitbucket: "bitbucket.org",
};

// Public DNS names only: at least one dot, no IP literals, no ports, no credentials.
const HOST = /^(?=.{1,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/;
const USERNAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,254}$/;

const $schema = z.string().optional();

const accountSchema = z
  .strictObject({
    type: providerSchema.describe(
      "API flavour of the host. Forgejo and Codeberg use the Gitea API.",
    ),

    host: z
      .string()
      .regex(HOST, { error: 'host must be a public hostname such as "gitlab.com"' })
      .optional()
      .describe(
        "Hostname without scheme. " +
          "Defaults: gitlab → gitlab.com, gitea → gitea.com, forgejo → codeberg.org. " +
          "codeberg supports codeberg.org only, bitbucket supports bitbucket.org only.",
      ),

    username: z
      .string()
      .regex(USERNAME, { error: "username is invalid" })
      .describe(
        "Username on that host. " +
          "The repository <username>/<username> must contain gitotal/config.json. " +
          "On Bitbucket this is the workspace ID.",
      ),
  })
  // Bitbucket Data Center has a different API, so only bitbucket.org is supported.
  .refine((a) => a.type !== "bitbucket" || !a.host || a.host.toLowerCase() === "bitbucket.org", {
    error: 'bitbucket only supports host "bitbucket.org"',
    path: ["host"],
  })
  // Shorthand for forgejo on codeberg.org; other Forgejo instances use type "forgejo".
  .refine((a) => a.type !== "codeberg" || !a.host || a.host.toLowerCase() === "codeberg.org", {
    error: 'codeberg only supports host "codeberg.org"',
    path: ["host"],
  });

export const githubConfigSchema = z
  .strictObject({
    $schema,
    accounts: z
      .array(accountSchema)
      .max(MAX_ACCOUNTS, { error: `at most ${MAX_ACCOUNTS} accounts are supported` }),
  })
  .meta({
    title: "gitotal GitHub config",
    description:
      "gitotal/config.json in github.com/<user>/<user>. " +
      "Lists the other Git hosting accounts to add to the gitotal profile. " +
      `Each listed account must confirm the link with ${SITE_URL}/schema/linked.json.`,
  });

export const linkedConfigSchema = z
  .strictObject({
    $schema,
    github: z
      .string({ error: 'config.json must have a "github" username' })
      .regex(GITHUB_LOGIN, { error: "github must be a GitHub username" })
      .describe("GitHub username allowed to list this account (case-insensitive)."),
  })
  .meta({
    title: "gitotal linked account config",
    description:
      "gitotal/config.json in <user>/<user> on GitLab, Gitea, Forgejo, Codeberg or Bitbucket. " +
      "Allows the named GitHub user to show this account on gitotal.",
  });

export interface LinkedAccountRef {
  type: LinkedProvider;
  host: string;
  username: string;
}

export type LinkedConfig = z.infer<typeof linkedConfigSchema>;

/** Published JSON Schemas, keyed by file name under /schema/. */
const toJsonSchema = (name: string, schema: z.ZodType) => ({
  $id: `${SITE_URL}/schema/${name}.json`,
  ...z.toJSONSchema(schema, { io: "input" }),
});

export const jsonSchemas: Record<string, unknown> = {
  github: toJsonSchema("github", githubConfigSchema),
  linked: toJsonSchema("linked", linkedConfigSchema),
};

function parse<T>(schema: z.ZodType<T>, json: unknown): T {
  const result = schema.safeParse(json);
  if (result.success) return result.data;

  const issue = result.error.issues[0]!;
  const path = issue.path.map((p) => (typeof p === "number" ? `[${p}]` : `.${String(p)}`));

  throw new Error(`config.json${path.join("")}: ${issue.message}`);
}

/**
 * Validates the GitHub-side config, fills in default hosts and drops duplicate accounts
 * (compared case-insensitively).
 *
 * @param json - The parsed contents of github.com/<user>/<user>/gitotal/config.json.
 * @returns The linked accounts to verify, hosts lower-cased.
 * @throws Error whose message starts with "config.json" and names the offending path.
 *
 * @example
 * parseGithubConfig({ accounts: [{ type: "gitlab", username: "me" }] });
 * // → { accounts: [{ type: "gitlab", host: "gitlab.com", username: "me" }] }
 */
export function parseGithubConfig(json: unknown): { accounts: LinkedAccountRef[] } {
  const seen = new Set<string>();
  const accounts: LinkedAccountRef[] = [];

  for (const a of parse(githubConfigSchema, json).accounts) {
    const ref = {
      type: a.type,
      host: (a.host ?? DEFAULT_HOSTS[a.type]).toLowerCase(),
      username: a.username,
    };

    const key = `${ref.type}:${ref.host}:${ref.username.toLowerCase()}`;
    if (!seen.has(key)) accounts.push(ref);
    seen.add(key);
  }

  return { accounts };
}

/**
 * Validates the config on a linked account, which names the GitHub user allowed to list it.
 *
 * @throws Error whose message starts with "config.json" and names the offending path.
 *
 * @example
 * parseLinkedConfig({ github: "ro80t" }); // → { github: "ro80t" }
 */
export const parseLinkedConfig = (json: unknown): LinkedConfig => parse(linkedConfigSchema, json);

/** A linked account counts only if its own config names this GitHub user back. */
export const allowsGithubUser = (config: LinkedConfig, githubLogin: string) =>
  config.github.toLowerCase() === githubLogin.toLowerCase();
