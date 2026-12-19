import { expect, test } from "@playwright/test";

test("home explains the site and has SEO tags", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/gitotal/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Git stats");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /GitHub/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://gitotal.com/",
  );
});

test("/<username> redirects to /u/<username>", async ({ request }) => {
  const res = await request.get("/octocat", { maxRedirects: 0 });
  expect(res.status()).toBe(301);
  expect(res.headers().location).toMatch(/\/u\/octocat$/);
});

test("site files are served, not redirected", async ({ request }) => {
  for (const path of [
    "/robots.txt",
    "/sitemap.xml",
    "/schema/github.json",
    "/schema/linked.json",
  ]) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status(), path).toBe(200);
  }
  expect(await (await request.get("/robots.txt")).text()).toContain(
    "Sitemap: https://gitotal.com/sitemap.xml",
  );
});

test("API rejects invalid usernames", async ({ request }) => {
  const res = await request.get("/api/u/-bad");
  expect(res.status()).toBe(400);
});

test("path tricks do not leak anything", async ({ request }) => {
  for (const path of [
    "/schema/__proto__.json",
    "/schema/constructor.json",
    "/schema/..%2F..%2Fpackage.json",
    "/schema/%2e%2e%2fpackage.json",
    "/api/u/..%2F..%2Fetc",
  ]) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect([400, 404]).toContain(res.status());
    expect(await res.text()).not.toContain('"devDependencies"');
  }
  // Encoded dot segments are normalized by the URL parser and stay inside the site.
  const dots = await request.get("/u/%2e%2e", { maxRedirects: 0 });
  expect(dots.status()).toBe(200);
  expect(await dots.text()).toContain("All your Git stats");
});

test("pages render under the CSP without console errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text()));
  page.on("pageerror", (err) => errors.push(err.message));

  for (const path of ["/", "/privacy", "/terms"]) {
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    expect(res?.headers()["content-security-policy"]).toContain("script-src");
  }
  // Client-side navigation exercises the hydrated app under the policy.
  await page.locator("a.logo").click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Git stats");

  expect(errors).toEqual([]);
});

test("unknown pages get the custom 404", async ({ page }) => {
  const res = await page.goto("/no/such/page");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Page not found");
});

test("security.txt is published", async ({ request }) => {
  const res = await request.get("/.well-known/security.txt");
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain("Contact: https://github.com/ro80t/gitotal/security");
});
