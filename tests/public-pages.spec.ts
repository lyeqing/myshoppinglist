import { expect, test } from "@playwright/test";
import { createServer, type Server } from "node:http";
import { writeFile } from "node:fs/promises";
let server: Server;
let events: Record<string, unknown>[] = [];
test.beforeAll(async () => {
  server = createServer((request, response) => {
    let raw = ""; request.on("data", chunk => { raw += chunk; }); request.on("end", () => {
      response.setHeader("Content-Type", "application/json");
      if (request.url === "/api/analytics/events") { events.push(JSON.parse(raw)); response.statusCode = 204; response.end(); }
      else if (request.url === "/api/analytics/forget") { const { visitorId } = JSON.parse(raw); events = events.filter(e => e.visitorId !== visitorId); response.statusCode = 204; response.end(); }
      else { response.statusCode = 401; response.end(JSON.stringify({ title: "Sign in required." })); }
    });
  });
  await new Promise<void>((done, reject) => { server.once("error", reject); server.listen(5499, "127.0.0.1", done); });
});
test.afterAll(async () => { await new Promise<void>((done, reject) => server.close(error => error ? reject(error) : done())); });
test.beforeEach(() => { events = []; });

test("document CSP uses fresh server nonces and rejects injected scripts without breaking hydration", async ({ page, request }) => {
  await page.addInitScript(() => {
    const state = window as typeof window & { cspViolations: string[] };
    state.cspViolations = [];
    document.addEventListener("securitypolicyviolation", event => state.cspViolations.push(event.effectiveDirective));
  });
  const first = await request.get("/features", { headers: { "x-nonce": "caller-controlled", "Content-Security-Policy": "default-src *" } });
  const second = await request.get("/features");
  const policy = first.headers()["content-security-policy"];
  expect(policy).toContain("object-src 'none'"); expect(policy).toContain("frame-ancestors 'none'");
  expect(policy).not.toContain("caller-controlled"); expect(policy).not.toBe(second.headers()["content-security-policy"]);
  if (test.info().project.name.startsWith("production-")) expect(policy).not.toContain("unsafe-eval");
  expect(first.headers()["x-content-type-options"]).toBe("nosniff");
  expect(first.headers()["referrer-policy"]).toBe("no-referrer");
  expect(first.headers()["x-frame-options"]).toBe("DENY");
  expect(first.headers()["x-powered-by"]).toBeUndefined();
  expect(first.headers()["cache-control"]).toContain("no-store");
  await page.goto("/privacy");
  await page.getByRole("button", { name: "Allow optional analytics" }).click();
  await page.goto("/features");
  await expect.poll(() => events.filter(e => e.name === "page_view").length).toBe(1);
  expect(await page.evaluate(() => (window as typeof window & { cspViolations: string[] }).cspViolations)).toEqual([]);
  // Inject into the network document: DevTools page.evaluate is privileged and bypasses CSP.
  await page.route("**/features", async route => {
    const response = await route.fetch();
    const html = (await response.text()).replace("</head>", "<script>window.injectedSecurityMarker = true</script></head>");
    await route.fulfill({ response, body: html });
  });
  await page.goto("/features");
  await expect.poll(() => page.evaluate(() => (window as typeof window & { cspViolations: string[] }).cspViolations)).toContain("script-src-elem");
  expect(await page.evaluate(() => (window as typeof window & { injectedSecurityMarker?: boolean }).injectedSecurityMarker)).toBeUndefined();
});

test("public content and metadata are present in initial HTML with a public-only sitemap", async ({ request }) => {
  const routes = ["/", "/features", "/how-it-works", "/extension", "/faq", "/pricing", "/support", "/privacy", "/terms"];
  const titles = new Set<string>();
  for (const route of routes) {
    const response = await request.get(route); expect(response.ok()).toBe(true); const html = await response.text();
    expect(html).toMatch(/<h1[\s>]/); expect(html).toContain('name="description"'); expect(html).toContain('rel="canonical"');
    expect(html).toContain('property="og:title"'); expect(html).toContain('name="twitter:card"');
    const title = html.match(/<title>([^<]+)<\/title>/)?.[1]; expect(title).toBeTruthy(); titles.add(title!);
    expect(html).not.toMatch(/name="robots" content="[^"]*noindex/);
  }
  expect(titles.size).toBe(routes.length);
  const home = await (await request.get("/")).text();
  expect(home).toContain('"@type":"SoftwareApplication"'); expect(home).not.toContain('"aggregateRating"');
  const extension = await (await request.get("/extension")).text(); expect(extension).not.toContain("D:\\pra\\"); expect(extension).not.toContain("Personal capture is being prepared");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect((sitemap.match(/<loc>/g) || []).length).toBe(routes.length); expect(sitemap).not.toContain("/admin"); expect(sitemap).not.toContain("/ai/");
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("User-Agent: *"); expect(robots).toContain("Allow: /"); expect(robots).toContain("Disallow: /api"); expect(robots).toContain("Disallow: /superadmin");
  expect(robots).not.toContain("GPTBot"); expect(robots).not.toContain("ClaudeBot");
});

test("public pages fit mobile and private pages remain noindex without private data", async ({ page }) => {
  test.setTimeout(90000); // Fifteen routes include first-time Next development compilation.
  for (const route of ["/features", "/how-it-works", "/extension", "/faq", "/pricing", "/privacy", "/terms"]) {
    await page.goto(route); await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.getByRole("navigation", { name: "About MyShoppingList" })).toBeVisible();
    await expect(page.getByRole("complementary", { name: "Analytics privacy" })).toHaveCount(route === "/privacy" ? 1 : 0);
  }
  for (const route of ["/settings", "/account/security", "/account/recovery", "/favorites", "/essentials", "/history", "/products/history", "/in-store", "/ai/connections", "/admin", "/superadmin"]) {
    await page.goto(route); await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  }
  await expect(page.getByRole("heading", { name: "Administrator access required" })).toBeVisible();
});

test("terms are available without sign-in and linked from the footer", async ({ page }) => {
  await page.goto("/features");
  const terms = page.getByRole("navigation", { name: "About MyShoppingList" }).getByRole("link", { name: "Terms", exact: true });
  await expect(terms).toHaveAttribute("href", "/terms");
  await terms.focus();
  await terms.press("Enter");
  await expect(page).toHaveURL(/\/terms$/);
  await expect(page.getByRole("heading", { level: 1, name: "Terms of Service", exact: true })).toBeVisible();
  const main = page.getByRole("main");
  await expect(main).toContainText("Louis Liu as an individual");
  await expect(main.getByRole("link", { name: "support@myshoppinglist.win", exact: true }).first()).toHaveAttribute("href", "mailto:support@myshoppinglist.win");
  await expect(main).toContainText("AI-reported prices are unverified and excluded from definitive basket totals");
  await expect(main).toContainText("Australian Consumer Law");
  await expect(main.getByRole("link", { name: "Privacy Policy", exact: true })).toHaveAttribute("href", "/privacy");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("campaign tracking requires consent, retains only a source slug and stops on withdrawal", async ({ page }) => {
  await page.goto("/features?utm_source=newsletter&unrelated=private-marker");
  await expect(page.getByRole("complementary", { name: "Analytics privacy" })).toHaveCount(0);
  expect(events).toHaveLength(0);
  const privacyLink = page.getByRole("link", { name: "Privacy", exact: true });
  // Use the keyboard: the Next development indicator can cover this footer link on mobile.
  await privacyLink.focus();
  await privacyLink.press("Enter");
  await page.getByRole("button", { name: "Allow optional analytics" }).click();
  await expect(page.getByRole("button", { name: "Analytics preferences · allowed" })).toBeVisible();
  expect(events).toHaveLength(0);
  await page.goto("/features?utm_source=newsletter&unrelated=private-marker");
  await expect.poll(() => events.filter(e => e.name === "page_view").length).toBe(1);
  await expect(page.getByRole("complementary", { name: "Analytics privacy" })).toHaveCount(0);
  await page.goto("/how-it-works");
  await expect.poll(() => events.filter(e => e.name === "page_view").length).toBe(2);
  expect(events.every(e => e.attribution === "newsletter")).toBe(true);
  expect(JSON.stringify(events)).not.toContain("private-marker"); expect(JSON.stringify(events)).not.toContain("https://");
  await page.getByRole("link", { name: "Start a shopping list", exact: true }).click();
  await expect.poll(() => events.some(e => e.name === "cta_click")).toBe(true);
  await privacyLink.focus();
  await privacyLink.press("Enter");
  await page.getByRole("button", { name: "Analytics preferences · allowed" }).click(); await page.getByRole("button", { name: "Decline analytics" }).click();
  await expect.poll(() => events.length).toBe(0);
  await page.goto("/features");
  await expect(page.getByRole("heading", { name: "Your shopping, kept together", exact: true })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Analytics privacy" })).toHaveCount(0);
  expect(events).toHaveLength(0);
});

test("the share image is a real PNG with no user-specific input", async ({ request }, info) => {
  const response = await request.get("/opengraph-image"); expect(response.ok()).toBe(true); expect(response.headers()["content-type"]).toContain("image/png");
  const png = await response.body(); expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  await writeFile(info.outputPath("opengraph.png"), png);
});

test("local production navigation measurements are recorded without a field-performance claim", async ({ page }, info) => {
  test.skip(!info.project.name.startsWith("production-"), "Use the production-build config for performance measurements.");
  await page.goto("/features"); await expect(page.getByRole("heading", { name: "Your shopping, kept together" })).toBeVisible();
  const measurement = await page.evaluate(() => {
    const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
    const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
    return { ttfbMs: Math.round(navigation.responseStart - navigation.requestStart), domContentLoadedMs: Math.round(navigation.domContentLoadedEventEnd),
      transferredResourceBytes: resources.reduce((sum, entry) => sum + entry.transferSize, 0), localOnly: true, networkOrCpuThrottled: false, fieldCoreWebVitalsVerified: false };
  });
  expect(Number.isFinite(measurement.ttfbMs)).toBe(true); expect(measurement.domContentLoadedMs).toBeGreaterThan(0);
  await info.attach("local-production-navigation.json", { body: JSON.stringify(measurement), contentType: "application/json" });
  console.info("Public-page local measurement:", JSON.stringify(measurement));
});
