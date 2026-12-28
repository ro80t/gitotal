<div align="center">

<a href="https://gitotal.com">
  <img src="public/icon.svg" alt="gitotal logo" width="112" height="112" />
</a>

# gitotal

**All your Git stats, in one place.**

Public repositories, stars, forks and followers from GitHub, GitLab, Gitea, Forgejo and Bitbucket —
including self-hosted instances — added up on a single, shareable page.

[![CI](https://github.com/ro80t/gitotal/actions/workflows/ci.yml/badge.svg)](https://github.com/ro80t/gitotal/actions/workflows/ci.yml)
[![Security](https://github.com/ro80t/gitotal/actions/workflows/security.yml/badge.svg)](https://github.com/ro80t/gitotal/actions/workflows/security.yml)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Vue](https://img.shields.io/badge/Vue-3-42b883?logo=vuedotjs&logoColor=white)
![Bun](https://img.shields.io/badge/Bun-1.4-000000?logo=bun&logoColor=white)

[**Website**](https://gitotal.com) ·
[Setup](#-link-your-accounts) ·
[API](#-api) ·
[Development](#-development) ·
[Contributing](.github/CONTRIBUTING.md) ·
[Security](.github/SECURITY.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/screenshot-dark.png" />
  <img src=".github/assets/screenshot-light.png" alt="gitotal home page" width="860" />
</picture>

</div>

---

## ✨ Features

- **One page for every host** — GitHub, GitLab, Gitea, Forgejo, Codeberg and Bitbucket, self-hosted
  instances included.
- **Verified in both directions** — an account only counts when it links back to the GitHub user,
  so nobody can claim accounts that aren't theirs.
- **No sign-up, no database** — configuration lives in your own repositories as two small JSON
  files with published [JSON Schemas](https://gitotal.com/schema/github.json).
- **Contributions too** — last-year contributions from every host, plus all-time GitHub
  contributions when a `GITHUB_TOKEN` is configured.
- **Activity charts** — a combined daily heatmap and a bar chart with a period (30 days,
  3 months, 12 months) and category (by account, by host, combined) picker, drawn in the browser
  from the same data.
- **Edge-fast and nearly free to run** — Cloudflare Workers plus the Cache API; no D1, no KV.
- **Open JSON API** — the same data at `/api/u/<username>`, CORS-enabled. See the
  [terms](https://gitotal.com/terms) for fair use.
- **Private by default** — no cookies, no analytics, strict CSP. See the
  [privacy page](https://gitotal.com/privacy).

## 🔗 Link your accounts

Profiles live at `https://gitotal.com/u/<github-username>`; `https://gitotal.com/<github-username>`
redirects there. GitHub stats show up automatically. To add other hosts:

**1. On GitHub** — add `gitotal/config.json` to your profile repository
`github.com/<you>/<you>`:

```json
{
  "$schema": "https://gitotal.com/schema/github.json",
  "accounts": [
    { "type": "gitlab", "username": "you" },
    { "type": "gitlab", "host": "gitlab.example.com", "username": "you" },
    { "type": "codeberg", "username": "you" },
    { "type": "gitea", "host": "git.example.com", "username": "you" },
    { "type": "bitbucket", "username": "your-workspace" }
  ]
}
```

| Field      | Required | Description                                                                                                                      |
| ---------- | :------: | -------------------------------------------------------------------------------------------------------------------------------- |
| `type`     |    ✓     | `gitlab`, `gitea`, `forgejo`, `codeberg` (shorthand for Forgejo on codeberg.org) or `bitbucket`.                                 |
| `host`     |          | Public hostname. Defaults to `gitlab.com`, `gitea.com`, `codeberg.org` and `bitbucket.org` (Codeberg, Bitbucket: own host only). |
| `username` |    ✓     | Your username on that host. Up to 8 accounts.                                                                                    |

**2. On every linked account** — add `gitotal/config.json` to the public `<name>/<name>`
repository on that host, pointing back to your GitHub account:

```json
{
  "$schema": "https://gitotal.com/schema/linked.json",
  "github": "your-github-username"
}
```

Changes appear within an hour. Accounts that can't be verified are listed on your profile with
the reason.

### How verification works

```mermaid
sequenceDiagram
    participant V as Visitor
    participant G as gitotal (Worker)
    participant GH as GitHub
    participant L as GitLab / Gitea / Forgejo / Bitbucket

    V->>G: GET /u/alice
    G->>GH: user + repositories
    G->>GH: alice/alice/gitotal/config.json
    loop each listed account
        G->>L: name/name/gitotal/config.json
        alt "github" is "alice"
            G->>L: user + repositories
        else missing or mismatched
            Note over G: listed as "not counted" with the reason
        end
    end
    G-->>V: totals (cached at the edge for 1 h)
```

## 📡 API

```sh
curl https://gitotal.com/api/u/<github-username>
```

```jsonc
{
  "username": "alice",
  "accounts": [
    {
      "provider": "github",
      "host": "github.com",
      "username": "alice",
      "repos": 42,
      "stars": 1280 /* … */,
    },
  ],
  "rejected": [{ "type": "gitlab", "host": "gitlab.com", "username": "bob", "reason": "…" }],
  "configError": null,
  "totals": {
    "accounts": 1,
    "repos": 42,
    "stars": 1280,
    "forks": 77,
    "followers": 300,
    "contributionsLastYear": 4516, // sum of every host's last-365-days count
    "contributionsAllTime": 9348, // GitHub only; null without GITHUB_TOKEN
  },
  "fetchedAt": "2026-01-01T00:00:00.000Z",
}
```

| Status | Meaning                       |
| :----: | ----------------------------- |
| `200`  | Profile                       |
| `400`  | Not a valid GitHub username   |
| `404`  | GitHub user not found         |
| `502`  | GitHub could not be reached   |
| `503`  | GitHub API rate limit reached |

### README card

`GET /card/<github-username>.svg` renders your totals as an SVG card, cached for 10 minutes.

| Query    | Default | Values                                                                                                                                                                                                                                                                                                                                                                       |
| -------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `theme`  | `light` | `light`, `dark`                                                                                                                                                                                                                                                                                                                                                              |
| `layout` | `stats` | `stats`; `compact` (one row of big numbers); `grid` (contributions over four tiles); `badge` (one-line pill); `heatmap` (contribution calendar across all hosts); `hosts` (one row per linked account); `trophies` (Bronze to Platinum tiers per total); `bars` (monthly contributions); `daily` (contributions per day, last 30 days); `donut` (contribution share by host) |

```html
<picture>
  <source
    media="(prefers-color-scheme: dark)"
    srcset="https://gitotal.com/card/<github-username>.svg?theme=dark"
  />
  <img src="https://gitotal.com/card/<github-username>.svg" alt="gitotal stats" />
</picture>
```

Errors use the same status codes as the JSON API, as plain text.

## 🛠 Development

**Requirements:** [Bun](https://bun.sh) 1.4+ and Node.js 24.22+ (required by the Void CLI).

```sh
git clone https://github.com/ro80t/gitotal.git
cd gitotal
bun install
bun run dev            # http://localhost:5173
```

| Script              | What it does                       |
| ------------------- | ---------------------------------- |
| `bun run dev`       | Dev server (Vite + workerd)        |
| `bun run build`     | Production build of the Worker     |
| `bun run preview`   | Serve the production build locally |
| `bun run typecheck` | `void prepare` + `vue-tsc`         |
| `bun run lint`      | oxlint                             |
| `bun run format`    | oxfmt (`format:check` to verify)   |
| `bun run test`      | Unit tests (Vitest)                |
| `bun run test:e2e`  | End-to-end tests (Playwright)      |

`GITHUB_TOKEN` is optional. Without it GitHub allows 60 API requests per hour; any token with no
scopes raises that to 5,000. Put it in `.env` locally, or `bunx void secret put GITHUB_TOKEN` in
production. A token also enables all-time GitHub contributions (GraphQL requires one). A revoked
token falls back to anonymous access automatically.

### Project structure

```text
pages/          Vue pages (server-rendered) and their .server.ts loaders
routes/         JSON API, SVG cards and generated JSON Schemas
middleware/     /<username> → /u/<username> redirect
src/            Config schemas (zod), providers, caching, shared code
tests/          Unit tests (Vitest)
e2e/            End-to-end tests (Playwright)
public/         Static assets, robots.txt, sitemap.xml, security.txt
```

### Stack

[Cloudflare Workers](https://workers.cloudflare.com) ·
[Void](https://void.cloud) · [Hono](https://hono.dev) · [Vue](https://vuejs.org) ·
[Zod](https://zod.dev) · [Bun](https://bun.sh) · [oxlint & oxfmt](https://oxc.rs) ·
[Vitest](https://vitest.dev) · [Playwright](https://playwright.dev)

## 🤝 Contributing

Issues and pull requests are welcome — please read the
[contributing guide](.github/CONTRIBUTING.md) first.

## 🔒 Security

Please report vulnerabilities privately via
[GitHub security advisories](https://github.com/ro80t/gitotal/security/advisories/new). See the
[security policy](.github/SECURITY.md).
