import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("void", () => ({ waitUntil: () => {} }));

const { parseGithubConfig, parseLinkedConfig, allowsGithubUser, jsonSchemas } =
  await import("../src/config");
const { redirectTarget } = await import("../src/redirect");
const { buildProfile } = await import("../src/profile");
const { enc, httpsUrl, fetchGitlab, fetchGitea, fetchGithub, fetchConfigFile, HttpError } =
  await import("../src/providers");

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

it("every top-level page and route is reserved from the username redirect", async () => {
  const { readdirSync } = await import("node:fs");
  const names = ["pages", "routes"].flatMap((dir) =>
    readdirSync(dir)
      .filter((name) => !name.startsWith("_") && !name.startsWith("."))
      .map((name) => name.replace(/(\.server)?\.(vue|ts)$/, ""))
      .filter((name) => name !== "index" && name !== "layout"),
  );

  expect(names.length).toBeGreaterThan(0);
  for (const name of names) expect(redirectTarget(`/${name}`)).toBeNull();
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
      return Response.json([
        { id: "..", username: "a", avatar_url: "javascript:x", web_url: "javascript:alert(1)" },
      ]);
    });

    expect(await fetchGitlab("evil.example", "a")).toBeNull();
    expect(urls).toEqual(["https://evil.example/api/v4/users?username=a"]);
  });

  it("builds profile links itself and sanitizes values", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) =>
      String(input).endsWith("/users/a")
        ? Response.json({
            login: "a",
            full_name: "x".repeat(10_000),
            avatar_url: "javascript:x",
            followers_count: "999",
            following_count: -1,
            created: "<script>",
          })
        : Response.json([{ fork: false, stars_count: "1e9", forks_count: 2 }]),
    );

    const stats = await fetchGitea("gitea", "git.example.com", "a");

    expect(stats).toMatchObject({
      url: "https://git.example.com/a",
      avatarUrl: null,
      followers: null,
      following: null,
      createdAt: null,
      repos: 1,
      stars: 0,
      forks: 2,
    });
    expect(stats?.name).toHaveLength(100);
  });

  it("rejects an instance that answers for a different user", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ login: "torvalds" }));

    expect(await fetchGitea("forgejo", "evil.example", "a")).toBeNull();
  });

  it("does not follow redirects to another origin", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(null, { status: 302, headers: { location: "https://internal.example/x" } }),
    );

    await expect(fetchGitea("gitea", "evil.example", "a")).rejects.toThrow(HttpError);
  });

  it("refuses oversized responses", async () => {
    const huge = JSON.stringify({ github: "a".repeat(100_000) });
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(huge));

    await expect(fetchConfigFile("https://evil.example/c.json")).rejects.toThrow("more than");
  });
});

describe("GITHUB_TOKEN", () => {
  afterEach(() => vi.restoreAllMocks());

  const githubUser = { login: "ro80t", public_repos: 0 };

  it("works without a token and sends no Authorization header", async () => {
    const auth: (string | null)[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      auth.push(new Headers(init?.headers).get("authorization"));
      return Response.json(auth.length === 1 ? githubUser : []);
    });

    expect((await fetchGithub("ro80t"))?.username).toBe("ro80t");
    expect(auth.every((a) => a === null)).toBe(true);
  });

  it("sends the token when set", async () => {
    const auth: (string | null)[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      auth.push(new Headers(init?.headers).get("authorization"));
      return Response.json(auth.length === 1 ? githubUser : []);
    });

    await fetchGithub("ro80t", "secret");
    expect(auth.every((a) => a === "Bearer secret")).toBe(true);
  });

  it("falls back to anonymous access when the token is rejected", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      if (new Headers(init?.headers).has("authorization")) {
        return new Response("bad credentials", { status: 401 });
      }
      return Response.json(String(input).includes("/repos") ? [] : githubUser);
    });

    expect((await fetchGithub("ro80t", "revoked"))?.username).toBe("ro80t");
  });
});
