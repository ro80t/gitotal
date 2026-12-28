import { describe, expect, it } from "vitest";
import { LAYOUTS, renderCard, type CardProfile } from "../src/card";

const account = (
  provider: "github" | "gitlab",
  username: string,
  contributionDays: Record<string, number> | null,
) => ({
  provider,
  host: `${provider}.com`,
  username,
  repos: 14,
  stars: null,
  contributionsLastYear: 5,
  contributionDays,
});

const profile: CardProfile = {
  username: "alice",
  accounts: [
    account("github", "alice", { "2026-01-01": 3 }),
    account("gitlab", "alice", { "2026-01-01": 2 }),
    account("gitlab", "<bob>", null),
  ],
  totals: {
    accounts: 3,
    repos: 42,
    stars: 1280,
    forks: 3,
    followers: 7,
    contributionsLastYear: 4516,
    contributionsAllTime: null,
  },
  fetchedAt: "2026-01-01T12:00:00.000Z",
};

describe("renderCard", () => {
  it("renders totals and each host once", () => {
    const svg = renderCard(profile, "light");
    expect(svg).toContain(">1,280</text>");
    expect(svg).toContain(">GitHub · GitLab</text>");
  });

  it("escapes text from the API", () => {
    const svg = renderCard({ ...profile, username: `<script>"&` }, "dark");
    expect(svg).not.toContain("<script>");
    expect(svg).toContain("&lt;script&gt;&quot;&amp;");
  });

  it.each(LAYOUTS)(
    "renders the %s layout with a dimensioned svg and escaped username",
    (layout) => {
      const svg = renderCard({ ...profile, username: "<x>" }, "dark", layout);
      expect(svg).toMatch(/^<svg [^>]*width="\d+(\.\d+)?" height="\d+(\.\d+)?"/);
      expect(svg).not.toContain("<x>");
    },
  );

  it.each(LAYOUTS.filter((layout) => layout !== "daily"))(
    "shows the last-year total in the %s layout",
    (layout) => {
      expect(renderCard(profile, "light", layout)).toContain("4,516");
    },
  );

  it("merges every host's days into the heatmap, ending on fetchedAt", () => {
    const svg = renderCard(profile, "light", "heatmap");
    expect(svg.match(/<rect [^>]*rx="2"/g)?.length).toBe(52 * 7 + 5);
    expect(svg).toContain('fill="#f97316" fill-opacity="0.3"');
  });

  it("lists each account with escaped names and a dash for missing stars", () => {
    const svg = renderCard(profile, "dark", "hosts");
    expect(svg).toContain(">GitLab · &lt;bob&gt;</text>");
    expect(svg).toContain(">14 repos · — stars</text>");
  });

  it("colours each trophy by the tier its total reaches", () => {
    const svg = renderCard(profile, "light", "trophies");
    expect(svg).toContain(">Gold</text>"); // 1,280 stars
    expect(svg).toContain(">Silver</text>"); // 2 Git hosts
    expect(svg).toContain(">—</text>"); // 3 forks: below Bronze
  });

  it("sums every host's days into the current month's bar", () => {
    const svg = renderCard(profile, "light", "bars");
    expect(svg).toContain(">Jan</text>");
    expect(svg.match(/<path d="M/g)?.length).toBe(1);
  });

  it("draws one bar per active day of the last 30, ending on fetchedAt", () => {
    const days = { "2025-12-02": 9, "2025-12-03": 4, "2025-12-25": 1, "2026-01-01": 3 };
    const svg = renderCard(
      { ...profile, accounts: [account("github", "alice", days), profile.accounts[1]!] },
      "light",
      "daily",
    );
    expect(svg.match(/<path d="M/g)?.length).toBe(3); // Dec 2 is the 31st day back
    expect(svg).toContain(">10 contributions in the last 30 days</text>");
    expect(svg).toContain(">Jan 1</text>");
    expect(svg).toContain(">Dec 25</text>");
    expect(svg).not.toContain(">Dec 26</text>");
  });

  it("shows a dash in the daily layout when no host exposes daily counts", () => {
    const accounts = [account("github", "alice", null)];
    expect(renderCard({ ...profile, accounts }, "light", "daily")).toContain(
      ">— contributions in the last 30 days</text>",
    );
  });

  it("splits the donut by host and handles a profile without contributions", () => {
    expect(renderCard(profile, "light", "donut")).toContain(">GitLab</text>");
    const empty = {
      ...profile,
      accounts: profile.accounts.map((a) => ({ ...a, contributionsLastYear: null })),
    };
    expect(renderCard(empty, "dark", "donut")).toContain("No contributions in the last year");
  });
});
