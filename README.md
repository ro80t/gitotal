# gitotal

All your public Git stats — GitHub, GitLab, Gitea, Forgejo (incl. self-hosted) — on one page at
[gitotal.com](https://gitotal.com).

- `gitotal.com/u/<github-username>` — profile page
- `gitotal.com/<github-username>` — 301 to the above
- `gitotal.com/api/u/<github-username>` — same data as JSON (CORS enabled)

## Linking accounts

1. In `github.com/<you>/<you>` add `gitotal/config.json`
   ([schema](https://gitotal.com/schema/github.json)):

   ```json
   {
     "$schema": "https://gitotal.com/schema/github.json",
     "accounts": [
       { "type": "gitlab", "username": "you" },
       { "type": "forgejo", "host": "codeberg.org", "username": "you" },
       { "type": "gitea", "host": "git.example.com", "username": "you" }
     ]
   }
   ```

2. On every linked account, add `gitotal/config.json` to the `<name>/<name>` repository
   ([schema](https://gitotal.com/schema/linked.json)). Accounts that don't point back are not counted:

   ```json
   { "$schema": "https://gitotal.com/schema/linked.json", "github": "your-github-name" }
   ```

## Stack

Cloudflare Workers · [Void](https://void.cloud) (Hono + Vue pages) · Cache API only (no D1/KV) ·
TypeScript · Bun · oxlint · oxfmt · Vitest · Playwright.

```sh
bun install
bun run dev          # http://localhost:5173
bun run test         # unit tests (vitest)
bun run test:e2e     # playwright (starts the dev server)
bun run lint && bun run format:check && bun run typecheck
bunx void deploy     # deploy to Cloudflare
```

Optional: `bunx void secret put GITHUB_TOKEN` raises GitHub's API limit from 60 to 5,000
requests/hour (any token with no scopes works). Locally, put it in `.env`.

Responses are cached per Cloudflare colo for 1 hour (10 minutes for unknown users).
Note that the Cache API is a no-op on `*.workers.dev`; it works on a custom domain.
