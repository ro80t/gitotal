import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("void", () => ({ waitUntil: () => {} }));

const { parseGithubConfig, parseLinkedConfig, allowsGithubUser, jsonSchemas } =
  await import("../src/config");
const { redirectTarget } = await import("../src/redirect");
const { niceStep, periodBuckets, sumBucket } = await import("../src/chart");
const { buildProfile, getProfile } = await import("../src/profile");
const {
  enc,
  httpsUrl,
  fetchGitlab,
  fetchGitea,
  fetchGithub,
  fetchBitbucket,
  fetchConfigFile,
  HttpError,
} = await import("../src/providers");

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
    expect(() => parseGithubConfig({ accounts: [{ type: "sourcehut", username: "a" }] })).toThrow(
      "type must be",
    );
    expect(() =>
      parseGithubConfig({
        accounts: [{ type: "bitbucket", host: "git.example.com", username: "a" }],
      }),
    ).toThrow('bitbucket only supports host "bitbucket.org"');
    expect(
      parseGithubConfig({ accounts: [{ type: "bitbucket", username: "a" }] }).accounts,
    ).toEqual([{ type: "bitbucket", host: "bitbucket.org", username: "a" }]);
    expect(() =>
      parseGithubConfig({
        accounts: [{ type: "codeberg", host: "git.example.com", username: "a" }],
      }),
    ).toThrow('codeberg only supports host "codeberg.org"');
    expect(parseGithubConfig({ accounts: [{ type: "codeberg", username: "a" }] }).accounts).toEqual(
      [{ type: "codeberg", host: "codeberg.org", username: "a" }],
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
            properties: { type: { enum: ["gitlab", "gitea", "forgejo", "codeberg", "bitbucket"] } },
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
    expect(profile?.totals).toMatchObject({
      accounts: 2,
      repos: 3,
      stars: 14,
      forks: 3,
      followers: 8,
    });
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

  it("logs the reason a host gives for a 403", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json(
        { message: "API rate limit exceeded" },
        { status: 403, headers: { "x-ratelimit-remaining": "0" } },
      ),
    );

    await expect(fetchGitea("gitea", "git.example.com", "a")).rejects.toThrow(HttpError);
    expect(warn.mock.calls[0]).toEqual([
      expect.objectContaining({
        message: "git.example.com 403 /api/v1/users/a",
        body: expect.stringContaining("API rate limit exceeded"),
        rateLimitRemaining: "0",
      }),
    ]);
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

  it("sends the token to api.github.com and nowhere else", async () => {
    const sent: { host: string; auth: string | null }[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = new URL(String(input));
      sent.push({ host: url.host, auth: new Headers(init?.headers).get("authorization") });
      return Response.json(url.pathname === "/users/ro80t" ? githubUser : []);
    });

    await fetchGithub("ro80t", "secret");
    for (const { host, auth } of sent) {
      expect(auth).toBe(host === "api.github.com" ? "Bearer secret" : null);
    }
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

describe("contributions", () => {
  afterEach(() => vi.restoreAllMocks());

  const day = (offsetDays: number) => new Date(Date.now() - offsetDays * 86_400_000);
  const dayKey = (offsetDays: number) => day(offsetDays).toISOString().slice(0, 10);

  it("sums GitHub's yearly GraphQL totals when a token is set", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/graphql")) {
        const calendar = (n: number) => ({ contributionCalendar: { totalContributions: n } });
        const year = new Date().getUTCFullYear();
        const weeks = [
          {
            contributionDays: [
              { date: dayKey(3), contributionCount: 4 },
              { date: dayKey(2), contributionCount: 0 },
              { date: "not a date", contributionCount: 9 },
              "junk",
            ],
          },
        ];
        return Response.json({
          data: {
            user: {
              lastYear: { contributionCalendar: { totalContributions: 40, weeks } },
              [`y${year - 1}`]: calendar(30),
              [`y${year}`]: calendar(20),
            },
          },
        });
      }
      const created = `${new Date().getUTCFullYear() - 1}-06-01T00:00:00Z`;
      return Response.json(
        url.endsWith("/users/ro80t") ? { login: "ro80t", created_at: created } : [],
      );
    });

    const stats = await fetchGithub("ro80t", "secret");
    expect(stats?.contributionsLastYear).toBe(40);
    expect(stats?.contributionsAllTime).toBe(50);
    expect(stats?.contributionDays).toStrictEqual({ [dayKey(3)]: 4 });
  });

  it("reads the public contribution graph without a token", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/contributions")) {
        return new Response(
          "<h2>\n  4,516\n  contributions\n    in the last year\n</h2>" +
            `<td tabindex="0" data-date="${dayKey(1)}" id="contribution-day-component-0-0">` +
            `<td data-date="${dayKey(2)}" id="contribution-day-component-0-1">` +
            '<tool-tip id="t1" for="contribution-day-component-0-0" class="sr-only">' +
            "1,234 contributions on May 1st.</tool-tip>" +
            '<tool-tip id="t2" for="contribution-day-component-0-1">No contributions on May 2nd.</tool-tip>',
        );
      }
      return Response.json(url.endsWith("/users/ro80t") ? { login: "ro80t" } : []);
    });

    const stats = await fetchGithub("ro80t");
    expect(stats?.contributionsLastYear).toBe(4516);
    expect(stats?.contributionsAllTime).toBeNull();
    expect(stats?.contributionDays).toStrictEqual({ [dayKey(1)]: 1234 });
  });

  it("counts only the last year from Gitea heatmaps and GitLab calendars", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/heatmap")) {
        return Response.json([
          { timestamp: Math.floor(day(10).getTime() / 1000), contributions: 3 },
          { timestamp: Math.floor(day(10).getTime() / 1000), contributions: 2 },
          { timestamp: Math.floor(day(400).getTime() / 1000), contributions: 99 },
          { timestamp: Math.floor(day(-30).getTime() / 1000), contributions: 99 },
          { timestamp: Number.MAX_SAFE_INTEGER, contributions: 99 },
        ]);
      }
      if (url.endsWith("/calendar.json")) {
        return Response.json({ [day(5).toISOString().slice(0, 10)]: 2, "2000-01-01": 99 });
      }
      if (url.includes("/api/v4/users?")) return Response.json([{ id: 1, username: "me" }]);
      if (url.endsWith("/api/v1/users/me")) return Response.json({ login: "me" });
      return Response.json([]);
    });

    const gitea = await fetchGitea("forgejo", "codeberg.org", "me");
    expect(gitea?.contributionsLastYear).toBe(5);
    expect(gitea?.contributionDays).toStrictEqual({ [dayKey(10)]: 5 });

    const gitlab = await fetchGitlab("gitlab.com", "me");
    expect(gitlab?.contributionsLastYear).toBe(2);
    expect(gitlab?.contributionDays).toStrictEqual({ [dayKey(5)]: 2 });
  });

  it("keeps the account when the contribution lookup fails", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/heatmap")) return new Response("boom", { status: 500 });
      return Response.json(url.endsWith("/api/v1/users/me") ? { login: "me" } : []);
    });

    const stats = await fetchGitea("gitea", "gitea.com", "me");
    expect(stats?.username).toBe("me");
    expect(stats?.contributionsLastYear).toBeNull();
    expect(stats?.contributionDays).toBeNull();
  });
});

describe("fetchBitbucket", () => {
  afterEach(() => vi.restoreAllMocks());

  it("reads the workspace and its public repository count", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/workspaces/me")) {
        return Response.json({
          slug: "me",
          name: "Me",
          created_on: "2020-01-01T00:00:00Z",
          links: { avatar: { href: "https://bitbucket.org/workspaces/me/avatar/" } },
        });
      }
      if (url.endsWith("/repositories/me?pagelen=0")) return Response.json({ size: 7, values: [] });
      return new Response(null, { status: 404 });
    });

    expect(await fetchBitbucket("me")).toMatchObject({
      provider: "bitbucket",
      url: "https://bitbucket.org/me",
      name: "Me",
      avatarUrl: "https://bitbucket.org/workspaces/me/avatar/",
      repos: 7,
      stars: null,
      forks: null,
      createdAt: "2020-01-01T00:00:00Z",
    });
    expect(await fetchBitbucket("ghost")).toBeNull();
  });
});

describe("getProfile cache", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("rebuilds when a cached profile does not match the schema", async () => {
    const stale = { profile: { username: "old", accounts: [], totals: { repos: 1 } } };
    vi.stubGlobal("caches", {
      default: { match: async () => Response.json(stale), put: async () => {} },
    });
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 404 }));

    expect(await getProfile("ghost")).toBeNull();
    expect(fetchSpy).toHaveBeenCalled();
  });
});

describe("fetchGitlab", () => {
  afterEach(() => vi.restoreAllMocks());

  it("counts projects that omit forked_from_project (anonymous responses)", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/api/v4/users?")) return Response.json([{ id: 1, username: "me" }]);
      if (url.includes("/projects?")) {
        return Response.json([
          { star_count: 3, forks_count: 1 },
          { star_count: 5, forks_count: 2, forked_from_project: { id: 9 } },
        ]);
      }
      return new Response(null, { status: 404 });
    });

    expect(await fetchGitlab("gitlab.com", "me")).toMatchObject({ repos: 2, stars: 3, forks: 1 });
  });
});

// Malicious or malformed JSON: thenables (the react2shell gadget), prototype keys, wrong shapes.
describe("hostile JSON", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const account = { type: "gitlab", username: "a" };
  const gadgetKeys = ["then", "__proto__", "constructor", "prototype", "status", "_response"];
  // JSON.parse keeps "__proto__" as an own key, exactly as a fetched file would arrive.
  const withKey = (base: object, key: string) =>
    JSON.parse(JSON.stringify(base).replace(/^\{/, `{${JSON.stringify(key)}:{"x":1},`)) as unknown;

  it.each(gadgetKeys)("rejects a %s key in github config", (key) => {
    expect(() => parseGithubConfig(withKey({ accounts: [account] }, key))).toThrow("config.json");
    expect(() => parseGithubConfig({ accounts: [withKey(account, key)] })).toThrow(
      "config.json.accounts[0]",
    );
  });

  it.each(gadgetKeys)("rejects a %s key in linked config", (key) => {
    expect(() => parseLinkedConfig(withKey({ github: "ro80t" }, key))).toThrow("config.json");
  });

  it("does not pollute Object.prototype", () => {
    const payload = JSON.parse('{"__proto__":{"polluted":true},"accounts":[]}') as unknown;

    expect(() => parseGithubConfig(payload)).toThrow("config.json");
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it.each<unknown>([
    null,
    [],
    "x",
    42,
    true,
    {},
    { accounts: null },
    { accounts: {} },
    { accounts: [null] },
    { accounts: ["gitlab"] },
    { accounts: [{ type: ["gitlab"], username: "a" }] },
    { accounts: [{ type: "gitlab" }] },
    { accounts: [{ type: "gitlab", username: 1 }] },
    { accounts: [{ type: "gitlab", username: "" }] },
    { accounts: [{ type: "gitlab", username: ".." }] },
    { accounts: [{ type: "gitlab", username: "../x" }] },
    { accounts: [{ type: "gitlab", username: "a/b" }] },
    { accounts: [{ type: "gitlab", username: "a".repeat(256) }] },
    { accounts: [{ type: "gitlab", host: "https://gitlab.com", username: "a" }] },
    { accounts: [{ type: "gitlab", host: "gitlab.com.", username: "a" }] },
    { accounts: [{ type: "gitlab", host: ["gitlab.com"], username: "a" }] },
    { accounts: [{ type: "gitlab", host: "", username: "a" }] },
    { $schema: 1, accounts: [] },
  ])("rejects github config %j", (json) => {
    expect(() => parseGithubConfig(json)).toThrow("config.json");
  });

  it.each<unknown>([
    null,
    [],
    {},
    { github: null },
    { github: ["ro80t"] },
    { github: "-bad" },
    { github: "a".repeat(40) },
    { github: "ro80t", extra: 1 },
  ])("rejects linked config %j", (json) => {
    expect(() => parseLinkedConfig(json)).toThrow("config.json");
  });

  it("strips then/__proto__ from upstream API responses so results are never thenable", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/workspaces/me")) {
        return new Response(
          '{"slug":"me","then":{"x":1},"__proto__":{"polluted":true},"constructor":{"x":1}}',
        );
      }
      return new Response('{"size":1,"then":"x"}');
    });

    const stats = await fetchBitbucket("me");

    expect(stats).not.toBeNull();
    expect(Object.keys(stats!)).not.toContain("then");
    expect(Object.keys(stats!)).not.toContain("__proto__");
    expect(Object.getPrototypeOf(stats)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it.each(["null", "[]", '"x"', "1", '{"slug":1}', '{"slug":["me"]}', '{"then":1}'])(
    "treats upstream JSON %s as not found",
    async (body) => {
      vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(body));
      expect(await fetchBitbucket("me")).toBeNull();
    },
  );

  it("strips then from cached profiles", async () => {
    const profile = {
      // oxlint-disable-next-line unicorn/no-thenable -- the gadget under test
      then: { x: 1 },
      username: "me",
      accounts: [],
      rejected: [],
      configError: null,
      totals: {
        accounts: 0,
        repos: 0,
        stars: 0,
        forks: 0,
        followers: 0,
        contributionsLastYear: 0,
        contributionsAllTime: null,
      },
      fetchedAt: "2026-01-01T00:00:00Z",
    };
    vi.stubGlobal("caches", {
      default: { match: async () => Response.json({ profile }), put: async () => {} },
    });

    const cached = await getProfile("me");

    expect(cached?.username).toBe("me");
    expect(Object.hasOwn(cached!, "then")).toBe(false);
  });
});

describe("periodBuckets", () => {
  const today = new Date("2026-12-20"); // a Sunday

  it.each([
    ["month", 30, "2026-11-21", "2026-12-21"],
    ["quarter", 13, "2026-09-27", "2026-12-27"],
    ["year", 12, "2026-01-01", "2027-01-01"],
  ] as const)("covers %s with contiguous bars", (period, length, from, to) => {
    const buckets = periodBuckets(period, today);
    expect(buckets.length).toBe(length);
    expect([buckets[0]!.from, buckets.at(-1)!.to]).toStrictEqual([from, to]);
    expect(buckets.every((b, i) => i === 0 || b.from === buckets[i - 1]!.to)).toBe(true);
  });

  it("sums only the days inside a bucket", () => {
    const [dec] = periodBuckets("year", today).slice(-1);
    const days: Record<string, number>[] = [
      { "2026-11-30": 5, "2026-12-01": 2, "2026-12-31": 3 },
      { "2026-12-20": 1 },
    ];
    expect(sumBucket(days, dec!)).toBe(6);
  });
});

describe("niceStep", () => {
  it.each([
    [0.3, 1],
    [1.5, 2],
    [3, 5],
    [7, 10],
    [42, 50],
    [130, 200],
  ])("rounds %d up to %d", (raw, step) => {
    expect(niceStep(raw)).toBe(step);
  });
});
