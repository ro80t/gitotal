import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("void", () => ({ waitUntil: () => {} }));

const { parseGithubConfig, parseLinkedConfig, allowsGithubUser, jsonSchemas } =
  await import("../src/config");
const { redirectTarget } = await import("../src/redirect");
const { buildProfile } = await import("../src/profile");
const { enc, httpsUrl, fetchGitlab, fetchGitea } = await import("../src/providers");

describe("redirectTarget", () => {
  it("redirects bare usernames", () => {
    expect(redirectTarget("/ro80t")).toBe("/u/ro80t");
    expect(redirectTarget("/ro80t/")).toBe("/u/ro80t");
  });
  it("leaves site paths alone", () => {
    for (const p of [
      "/",
      "/u",
      "/api",
      "/schema",
      "/robots.txt",
      "/sitemap.xml",
      "/favicon.ico",
      "/u/ro80t",
      "/a/b",
      "/-bad",
    ]) {
      expect(redirectTarget(p)).toBeNull();
    }
  });
});

describe("config parsing", () => {
  it("fills default hosts and dedupes", () => {
    const { accounts } = parseGithubConfig({
      accounts: [
        { type: "gitlab", username: "a" },
        { type: "gitlab", host: "GitLab.com", username: "A" },
        { type: "forgejo", username: "b" },
      ],
    });
    expect(accounts).toEqual([
      { type: "gitlab", host: "gitlab.com", username: "a" },
      { type: "forgejo", host: "codeberg.org", username: "b" },
    ]);
  });
  it("rejects unsafe hosts and bad types", () => {
    for (const host of ["127.0.0.1", "localhost", "evil.com:8080", "user@evil.com", "evil.com/x"]) {
      expect(() =>
        parseGithubConfig({ accounts: [{ type: "gitea", host, username: "a" }] }),
      ).toThrow("host must be a public hostname");
    }
    expect(() => parseGithubConfig({ accounts: [{ type: "bitbucket", username: "a" }] })).toThrow(
      "type must be",
    );
    expect(() =>
      parseGithubConfig({ accounts: Array(9).fill({ type: "gitlab", username: "a" }) }),
    ).toThrow("at most 8 accounts");
  });
  it("matches github users case-insensitively", () => {
    expect(allowsGithubUser(parseLinkedConfig({ github: "Ro80t" }), "ro80t")).toBe(true);
    expect(allowsGithubUser(parseLinkedConfig({ github: "someone" }), "ro80t")).toBe(false);
    expect(() => parseLinkedConfig({ github: 1 })).toThrow("github");
  });
});

describe("generated JSON Schemas", () => {
  it("describe both config formats", () => {
    expect(jsonSchemas.github).toMatchObject({
      $id: "https://gitotal.com/schema/github.json",
      $schema: "https://json-schema.org/draft/2020-12/schema",
      type: "object",
      required: ["accounts"],
      additionalProperties: false,
      properties: {
        accounts: {
          maxItems: 8,
          items: {
            required: ["type", "username"],
            properties: { type: { enum: ["gitlab", "gitea", "forgejo"] } },
          },
        },
      },
    });
    expect(jsonSchemas.linked).toMatchObject({
      $id: "https://gitotal.com/schema/linked.json",
      required: ["github"],
    });
  });
});

describe("buildProfile", () => {
  afterEach(() => vi.restoreAllMocks());

  const json = (body: unknown) => Response.json(body);
  const routes: Record<string, () => Response> = {
    "https://api.github.com/users/ro80t": () =>
      json({
        login: "ro80t",
        name: "R",
        avatar_url: "a",
        html_url: "h",
        public_repos: 2,
        followers: 5,
        following: 1,
        created_at: "2020-01-01",
      }),
    "https://api.github.com/users/ro80t/repos?type=owner&per_page=100&page=1": () =>
      json([
        { fork: false, stargazers_count: 10, forks_count: 2 },
        { fork: true, stargazers_count: 99, forks_count: 99 },
      ]),

    "https://raw.githubusercontent.com/ro80t/ro80t/HEAD/gitotal/config.json": () =>
      json({
        accounts: [
          { type: "forgejo", username: "mine" },
          { type: "forgejo", username: "notmine" },
          { type: "gitlab", username: "noconfig" },
        ],
      }),

    "https://codeberg.org/api/v1/repos/mine/mine/raw/gitotal/config.json": () =>
      json({ github: "RO80T" }),
    "https://codeberg.org/api/v1/repos/notmine/notmine/raw/gitotal/config.json": () =>
      json({ github: "someone-else" }),

    "https://codeberg.org/api/v1/users/mine": () =>
      json({
        login: "mine",
        full_name: "",
        avatar_url: "x",
        followers_count: 3,
        following_count: 0,
        created: "2021-01-01",
      }),
    "https://codeberg.org/api/v1/users/mine/repos?limit=50&page=1": () =>
      json([{ fork: false, stars_count: 4, forks_count: 1 }]),
  };

  it("counts only accounts that link back", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const handler = routes[String(input)];
      return handler ? handler() : new Response("not found", { status: 404 });
    });
    const profile = await buildProfile("ro80t");
    expect(profile?.accounts.map((a) => `${a.provider}:${a.username}`)).toEqual([
      "github:ro80t",
      "forgejo:mine",
    ]);
    expect(profile?.rejected.map((r) => r.username)).toEqual(["notmine", "noconfig"]);
    expect(profile?.totals).toEqual({ accounts: 2, repos: 3, stars: 14, forks: 3, followers: 8 });
    expect(profile?.configError).toBeNull();
  });

  it("returns null for unknown github users", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("", { status: 404 }));
    expect(await buildProfile("ghost")).toBeNull();
  });
});

describe("hostile upstream data", () => {
  afterEach(() => vi.restoreAllMocks());

  it("refuses dot segments and encodes slashes", () => {
    expect(() => enc("..")).toThrow("invalid path segment");
    expect(() => enc(".")).toThrow("invalid path segment");
    expect(enc("a/../b")).toBe("a%2F..%2Fb");
  });

  it("keeps only https URLs", () => {
    expect(httpsUrl("https://x.dev/a.png")).toBe("https://x.dev/a.png");
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "http://x.dev", 1, null]) {
      expect(httpsUrl(bad)).toBeNull();
    }
  });

  it("a malicious GitLab cannot inject links or traverse paths", async () => {
    const urls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      urls.push(String(input));
      return String(input).includes("/users?username=")
        ? Response.json([
            {
              id: "..",
              username: "a",
              name: "",
              avatar_url: "javascript:x",
              web_url: "javascript:alert(1)",
            },
          ])
        : Response.json([]);
    });
    await expect(fetchGitlab("evil.example", "a")).rejects.toThrow("invalid path segment");
    expect(urls.every((u) => u.startsWith("https://evil.example/"))).toBe(true);
  });

  it("builds profile links itself instead of trusting the instance", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) =>
      String(input).endsWith("/users/a")
        ? Response.json({
            login: "a",
            full_name: "",
            avatar_url: "javascript:x",
            followers_count: 0,
            following_count: 0,
            created: "",
          })
        : Response.json([]),
    );
    const stats = await fetchGitea("gitea", "git.example.com", "a");
    expect(stats?.url).toBe("https://git.example.com/a");
    expect(stats?.avatarUrl).toBeNull();
  });
});
