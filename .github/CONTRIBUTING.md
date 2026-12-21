# Contributing to gitotal

Thanks for helping out! This guide covers how to set up the project, what we expect in a pull
request, and how to add support for a new Git host.

## Ground rules

- Be kind. Assume good intent and keep discussions about the code.
- **Security issues are not public issues.** Report them privately through
  [GitHub security advisories](https://github.com/ro80t/gitotal/security/advisories/new).
- For anything bigger than a bug fix, open an issue first so we can agree on the approach before
  you spend time on it.

## Getting started

You need [Bun](https://bun.sh) 1.4+ and Node.js 24.22+ (the Void CLI requires it).

```sh
git clone https://github.com/<you>/gitotal.git
cd gitotal
bun install
bun run dev    # http://localhost:5173
```

A `GITHUB_TOKEN` in `.env` is optional, but saves you from GitHub's 60 requests/hour limit while
developing. A token with no scopes is enough.

## Before you open a pull request

Run the same checks CI runs:

```sh
bun run typecheck
bun run lint
bun run format:check   # bun run format to fix
bun run test
bun run build && CI=1 bun run test:e2e   # E2E against the production build
```

- Add or update tests for behaviour you change. Unit tests live in `tests/`, end-to-end tests in
  `e2e/`.
- Tests must not depend on live GitHub/GitLab/Gitea APIs; mock `fetch` instead.
- Keep pull requests focused. One topic per PR is much easier to review.

## Code style

- TypeScript in strict mode; formatting and linting are enforced by oxfmt and oxlint.
- Prefer clear names over comments. Comment the _why_ and anything non-obvious, keep comments
  short, and give exported functions a doc comment.
- Keep dependencies minimal — gitotal aims to run on Cloudflare's free tier with no database.
- Treat everything from a config file or an upstream API as untrusted: validate it, encode path
  segments with `enc()`, and only render URLs that pass `httpsUrl()`.

## Commit messages

We use [Conventional Commits](https://www.conventionalcommits.org):

```text
feat: support Gogs instances
fix(gitlab): count forks when forks_count is missing
docs: explain the linked config schema
chore(deps): bump vite to 8.5.0
```

## Project layout

| Path               | Purpose                                                                 |
| ------------------ | ----------------------------------------------------------------------- |
| `pages/`           | Vue pages and their `.server.ts` loaders and `head()`                   |
| `routes/`          | JSON API (`/api/u/:username`) and generated JSON Schemas                |
| `middleware/`      | The `/<username>` → `/u/<username>` redirect                            |
| `src/config.ts`    | zod schemas for both `config.json` formats (source of the JSON Schemas) |
| `src/providers.ts` | Fetching and sanitising stats from each Git host                        |
| `src/profile.ts`   | Verification, totals and the Cache API layer                            |
| `src/components/`  | Vue components: `landing/`, `profile/` and `charts/` (client-only)      |

New top-level pages must be added to `RESERVED` in `src/redirect.ts`; a unit test fails if you
forget.

## Adding a Git host

1. Add the type to `providerSchema` in `src/config.ts` (and a default host if there is an obvious
   one). The JSON Schema updates itself.
2. Add a `fetch<Host>()` in `src/providers.ts` that returns `AccountStats`, and a `configUrl`
   entry for reading `<name>/<name>/gitotal/config.json`. Fetch through `getJson(url, schema)`
   with a zod schema built from the field schemas (`count`, `optionalCount`, `shortText`, `date`,
   `httpsUrlSchema`) and use `sumRepos`, so responses stay size-limited and validated.
3. Wire it into `resolveLinked()` in `src/profile.ts`.
4. Stay within the subrequest budget: a profile may make at most 50 upstream requests.
5. Add unit tests with a mocked `fetch`, including hostile responses.
6. Update the setup section on the home page and the README.

## Agent skills

The repository ships agent skills under `.agents/skills/` (linked into `.claude/skills/`),
installed with `bunx skills` and pinned in `skills-lock.json`. Don't edit them by hand; they are
updated by the scheduled `skills-update` workflow.
