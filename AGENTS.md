# AGENTS.md

gitotal adds up public Git stats (GitHub plus linked GitLab, Gitea, Forgejo and Bitbucket
accounts) on one page. It runs as a single Cloudflare Worker on the free plan, with no database.
Stack: Void + Hono + Vue (SSR), zod, Bun.

Setup, project layout, code style and "adding a Git host" are in
[.github/CONTRIBUTING.md](.github/CONTRIBUTING.md). Read it first; this file only adds what an
agent tends to get wrong.

## Commands

```sh
bun run typecheck && bun run lint && bun run format:check && bun run test   # what CI runs
bun run build && CI=1 bun run test:e2e                                      # E2E on the prod build
bun run format                                                              # fix formatting
```

Run them all before calling a change done. Unit tests never hit the network: mock `fetch`.

## Untrusted input: always zod

Everything from outside is untrusted: config files, every upstream API (self-hosted instances
are attacker-controlled), and the edge cache.

- Fetch JSON only through `getJson(url, schema)` in `src/providers.ts`. It caps the body size and
  returns `null` on 404 or on a schema mismatch. Never `JSON.parse` and cast.
- Upstream field schemas fall back instead of failing (`count`, `optionalCount`, `shortText`,
  `date`, `httpsUrlSchema` all use `.catch`), so one bad field doesn't drop the account.
- Validate list items one by one (`unknownList` + `safeParse`), not with `z.array(itemSchema)`.
- zod v4: `z.unknown()` inside `z.object` is a **required** key. Add `.optional()` for fields a
  host may omit (GitLab omits `forked_from_project` anonymously, which once zeroed every count).
- Config files use `z.strictObject`, so unknown keys (`then`, `__proto__` …) are rejected.
  Upstream and cache schemas use `z.object`, which strips them. The `hostile JSON` tests in
  `tests/gitotal.test.ts` guard this; keep them passing.
- Encode URL path segments with `enc()`; render only URLs that pass the https check.

## Cache and data shape

- Profiles are cached per colo with the Cache API. The key includes `__BUILD_ID__` (set by
  `define` in `vite.config.ts`, and in `vitest.config.ts` for tests), so each deploy starts cold.
- `Profile` and `AccountStats` are inferred from zod schemas. Change the schema, not a separate
  interface. A cached entry that no longer parses is treated as a miss.
- Pages must tolerate `null` counts: Bitbucket has no stars, forks or followers.

## Limits

- A request may make at most 50 upstream subrequests (Workers free plan). `MAX_ACCOUNTS` in
  `src/config.ts` and the repo page caps in `src/providers.ts` are sized for that. Recheck the
  budget when adding requests.
- Hosts must be public DNS names over https: no IPs, `localhost` or ports (SSRF guard). Don't
  relax this.

## Deploy

- `bunx void deploy --platform cloudflare` runs from CI on pushes to `main`.
- Cloudflare settings live in the `cloudflare` key of `void.config.ts`. Don't add a root
  `wrangler.jsonc`: Void refuses one when `void.config.ts` exists. `.void-wrangler.jsonc` is
  generated; `void.lock.json` is generated too but committed.
- `routes`, `workers_dev` and `preview_urls` must match the Cloudflare dashboard. If they're
  missing, Void stops the deploy rather than drop traffic.

## Lint gotchas (oxlint, vitest plugin)

- `expect()` takes one argument. For per-case labels use `it.each`.
- `toThrow()` needs a message, e.g. `toThrow("config.json")`.
- An object literal with a `then` key fails `unicorn/no-thenable`. In tests that build such
  gadgets on purpose, disable it for that line with a reason.
- oxfmt may split `z.strictObject(` across lines (`z\n  .strictObject(`). Keep that in mind when
  grepping or scripting edits.

## Conventions

- Conventional Commits (`feat:`, `fix(gitlab):` …).
- New top-level pages or routes must be added to `RESERVED` in `src/redirect.ts`. A test fails if
  you forget.
- When providers or config fields change, update the README, the setup section of
  `pages/index.vue` and `pages/privacy.vue`.
- `.agents/skills/` is managed by `bunx skills` (`skills-lock.json`); don't edit it by hand.
