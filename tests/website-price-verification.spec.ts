import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const checked = "2026-12-05T06:00:00Z";
const productUrl = "https://www.coles.com.au/product/fixture-milk-12345";
async function fixture(page: Page, outcome = "Saved", failFirst = false) {
  const requests: Record<string, unknown>[] = [];
  let account = 1;
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/auth/me")) return route.fulfill({ json: { account: { id: account, displayName: "Fixture", isTrial: false }, shoppingListId: 7, sessionExpiresDate: "2099-01-01T00:00:00Z" } });
    if (path.endsWith("/shopping-lists/manage")) return route.fulfill({ json: { lists: [{ id: 7, name: "Separate comparison test" }] } });
    if (path.endsWith("/research/instructions")) return route.fulfill({ json: { version: "2026-11-14.1", rules: [] } });
    if (path.endsWith("/research")) return route.fulfill({ json: [] });
    if (path.endsWith("/items")) return route.fulfill({ json: { items: [{ id: 11, product: { id: 21, name: "Fixture Milk 2L" }, updatedDate: checked, isPurchased: false, isHidden: false }], nextBeforeId: null } });
    if (path.endsWith("/website-price-verifications")) {
      requests.push(route.request().postDataJSON());
      if (failFirst && requests.length === 1) return route.abort("failed");
      return route.fulfill({ json: { id: "fixture-receipt", status: outcome, message: outcome === "Saved" ? "Saved a private online observation." : "No eligible price was saved.",
        url: productUrl, createdAt: checked, checkedAt: checked, product: { name: "Fixture Milk 2L", packSize: 2, packUnit: "L", packQuantity: 1 },
        price: outcome === "MissingPrice" ? null : 4, currency: "AUD", priceScope: outcome === "Saved" ? "Online" : "Unknown", includedInComparison: outcome === "Saved" } });
    }
    return route.fulfill({ status: 404, json: {} });
  });
  await page.goto("/research?listId=7");
  const panel = page.getByRole("region", { name: "Check a retailer price", exact: true });
  await expect(panel.getByRole("combobox", { name: "List item", exact: true })).toHaveValue("11");
  return { requests, panel, changeAccount: () => { account = 2; } };
}

test("checks a selected product explicitly and returns the exact list link", async ({ page }) => {
  const f = await fixture(page);
  expect(f.requests).toHaveLength(0);
  await f.panel.getByLabel("Retailer product URL", { exact: true }).fill(productUrl);
  await f.panel.getByRole("button", { name: "Check retailer price", exact: true }).click();
  await expect(f.panel.getByText("Saved price observation", { exact: true })).toBeVisible();
  await expect(f.panel).toContainText("$4.00");
  await expect(f.panel).toContainText("Scope: Online");
  await expect(f.panel.getByRole("link", { name: "Open this shopping list" })).toHaveAttribute("href", "/?listId=7");
  expect(f.requests).toHaveLength(1);
  expect(f.requests[0]).toMatchObject({ listId: 7, itemId: 11, expectedUpdatedDate: checked, url: productUrl });
  expect(f.requests[0]).not.toHaveProperty("price");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

for (const outcome of ["NotComparable", "MissingPrice", "Unavailable", "IdentityConflict", "IdentityIncomplete", "Conflict"]) {
  test(`keeps ${outcome} outside confirmed totals`, async ({ page }) => {
    const f = await fixture(page, outcome);
    await f.panel.getByLabel("Retailer product URL", { exact: true }).fill(productUrl);
    await f.panel.getByRole("button", { name: "Check retailer price", exact: true }).click();
    await expect(f.panel).toContainText("No comparable price was saved");
    await expect(f.panel.getByText("Saved price observation", { exact: true })).toHaveCount(0);
  });
}

test("recovers uncertain responses using the exact request and clears private results on account change", async ({ page }) => {
  const f = await fixture(page, "Saved", true);
  await f.panel.getByLabel("Retailer product URL", { exact: true }).fill(productUrl);
  await f.panel.getByRole("button", { name: "Check retailer price", exact: true }).click();
  await expect(f.panel.getByRole("alert")).toBeVisible();
  await page.reload();
  await f.panel.getByRole("button", { name: "Recover check result", exact: true }).click();
  await expect(f.panel.getByText("Saved price observation", { exact: true })).toBeVisible();
  expect(f.requests[1]).toEqual(f.requests[0]);
  f.changeAccount();
  await page.evaluate(() => window.dispatchEvent(new Event("myshoppinglist-session-changed")));
  await expect(page.getByText("Saved price observation", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Retailer product URL", { exact: true })).toHaveValue("");
});

test("prepared AI requests explicitly keep the connection read-only", async ({ page }) => {
  await fixture(page);
  await page.getByLabel("Product or shopping request").fill("Compare milk");
  await page.getByRole("button", { name: "Prepare AI request", exact: true }).click();
  await expect(page.getByLabel("Prepared research request")).toHaveValue(/Keep my MyShoppingList connection read-only/);
  await expect(page.getByLabel("Prepared research request")).toHaveValue(/do not submit research, add products or change anything through MCP/);
  await expect(page.getByLabel("Prepared research request")).toHaveValue(/packUnit, gtin/);
});

test("shows identity and scope explanations without presenting observed prices as saved", async ({ page }) => {
  const f = await fixture(page);
  const message = "The retailer and list item have conflicting identity evidence. Different fields: brand. Missing on one or both records: barcode, pack count. No price was saved. Price location or delivery scope is also unconfirmed.";
  await page.route("**/api/website-price-verifications", route => route.fulfill({ json: {
    id: "fixture-receipt", status: "IdentityConflict", message, url: productUrl, createdAt: checked, checkedAt: checked,
    price: 5, currency: "AUD", priceScope: "Unknown", includedInComparison: false,
  } }));
  await f.panel.getByLabel("Retailer product URL", { exact: true }).fill(productUrl);
  await f.panel.getByRole("button", { name: "Check retailer price", exact: true }).click();
  await expect(f.panel.getByText(message, { exact: true })).toBeVisible();
  await expect(f.panel).toContainText("Observed: $5.00");
  await expect(f.panel).toContainText("Scope: Unknown");
  await expect(f.panel.getByText("Saved price observation", { exact: true })).toHaveCount(0);
});

test("an explicit stale-item rejection allows reloading and a new check", async ({ page }) => {
  const f = await fixture(page);
  await page.route("**/api/website-price-verifications", route => route.fulfill({ status: 409, json: { title: "This item changed. Reload it before checking." } }));
  await f.panel.getByLabel("Retailer product URL", { exact: true }).fill(productUrl);
  await f.panel.getByRole("button", { name: "Check retailer price", exact: true }).click();
  await expect(f.panel.getByRole("alert")).toContainText("This item changed");
  await expect(f.panel.getByRole("button", { name: "Recover check result", exact: true })).toHaveCount(0);
  await f.panel.getByRole("button", { name: "Reload items", exact: true }).click();
  await expect(f.panel.getByRole("button", { name: "Check retailer price", exact: true })).toBeEnabled();
});

for (const priced of [0, 1]) {
  test(`cost cards distinguish ${priced ? "known partial subtotals" : "unknown totals"} from a free basket`, async ({ page }) => {
    await fixture(page);
    const items = [11, 12].map(id => ({ item: { id, shoppingListId: 7, quantity: 1, notes: null,
      isPurchased: false, isHidden: false, preferredShopId: null, addedDate: checked, updatedDate: checked,
      product: { id: id + 10, name: `Test product ${id}`, brand: null, variant: null, packQuantity: 1, packSize: 500, packUnit: "g", imageUrl: null } }, prices: [] }));
    const missing = items.slice(priced).map(row => ({ itemId: row.item.id, name: row.item.product.name, reason: "No saved price" }));
    const basket = { name: "Lowest total across shops", shopId: null, subtotal: priced ? 4 : 0, pricedCount: priced, missingItems: missing };
    await page.route("**/api/shopping-lists/7/plan", route => route.fulfill({ json: { id: 7, name: "Separate comparison test", items,
      lowest: basket, retailers: [{ ...basket, shopId: 1, name: "Coles" }] } }));
    await page.route("**/api/shopping-lists/7/imports**", route => route.fulfill({ json: { items: [], nextBeforeId: null } }));
    await page.goto("/?listId=7");
    const summary = page.getByRole("region", { name: "Shopping cost summary", exact: true });
    await expect(summary.getByRole("heading", { name: "Known prices across stores", exact: true })).toBeVisible();
    await expect(summary.getByRole("heading", { name: "Lowest total across shops", exact: true })).toHaveCount(0);
    if (priced) {
      await expect(summary.getByText("Known subtotal", { exact: true })).toHaveCount(2);
      await expect(summary).toContainText("$4.00");
    } else {
      await expect(summary.getByText("Total unknown", { exact: true })).toHaveCount(2);
      await expect(summary).not.toContainText("$0.00");
    }
    await expect(summary).toContainText("Partial subtotals cannot establish the cheapest complete basket");
  });
}

test("real gateway handler admits only bounded verification routes and forwards the account fence", async () => {
  const encode = (source: string) => `data:text/javascript;base64,${Buffer.from(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText).toString("base64")}`;
  const root = process.cwd();
  const origin = encode((await readFile(`${root}/src/lib/server-api-origin.ts`, "utf8")).replace('import "server-only";', ""));
  const ingress = encode((await readFile(`${root}/src/lib/server-api-ingress.ts`, "utf8")).replace('import "server-only";', ""));
  const source = await readFile(`${root}/src/app/api/[...path]/route.ts`, "utf8");
  const gateway = await import(encode(source.replace("@/lib/server-api-origin", origin).replace("@/lib/server-api-ingress", ingress)));
  const { NextRequest } = await import("next/server.js");
  const keys = ["MYSHOPPINGLIST_INTERNAL_API_URL", "MYSHOPPINGLIST_API_URL", "MYSHOPPINGLIST_PUBLIC_ORIGIN"];
  const previous = keys.map(key => process.env[key]);
  const originalFetch = globalThis.fetch;
  const calls: { url: string; headers: Headers }[] = [];
  try {
    process.env.MYSHOPPINGLIST_INTERNAL_API_URL = "http://api.test";
    process.env.MYSHOPPINGLIST_API_URL = "https://public.example";
    process.env.MYSHOPPINGLIST_PUBLIC_ORIGIN = "http://website.test";
    globalThis.fetch = async (input, init) => {
      calls.push({ url: String(input), headers: new Headers(init?.headers) });
      return Response.json({ status: "Checking" });
    };
    const receipt = "11111111-1111-4111-8111-111111111111";
    async function invoke(method: string, path: string, body = "{}", extra: Record<string, string> = {}, query = "") {
      const request = new NextRequest(`http://website.test/api/${path}${query}`, { method,
        headers: { "Content-Type": "application/json", "X-MyShoppingList-Request": "1", "X-MyShoppingList-Account": "7", Origin: "http://website.test", ...extra },
        ...(method === "GET" ? {} : { body }),
      });
      return gateway[method](request, { params: Promise.resolve({ path: path.split("/") }) });
    }
    expect((await invoke("POST", "website-price-verifications")).status).toBe(200);
    expect((await invoke("GET", `website-price-verifications/${receipt}`)).status).toBe(200);
    expect(calls).toHaveLength(2);
    expect(calls.every(c => c.headers.get("X-MyShoppingList-Account") === "7")).toBe(true);
    for (const [method, path, body, extra, query, status] of [
      ["GET", "website-price-verifications", "", {}, "", 404],
      ["POST", `website-price-verifications/${receipt}`, "{}", {}, "", 404],
      ["DELETE", `website-price-verifications/${receipt}`, "{}", {}, "", 404],
      ["GET", "website-price-verifications/not-a-uuid", "", {}, "", 404],
      ["GET", `website-price-verifications/${receipt}`, "", {}, "?private=1", 400],
      ["POST", "website-price-verifications", "{}", { "X-MyShoppingList-Request": "" }, "", 403],
      ["POST", "website-price-verifications", "{}", { "Content-Type": "text/plain" }, "", 415],
      ["POST", "website-price-verifications", "x".repeat(8193), {}, "", 413],
      ["GET", `website-price-verifications/${receipt}`, "", { "X-MyShoppingList-Account": "invalid" }, "", 400],
    ] as [string, string, string, Record<string, string>, string, number][]) {
      expect((await invoke(method, path, body, extra, query)).status).toBe(status);
    }
    expect(calls).toHaveLength(2);
  } finally {
    globalThis.fetch = originalFetch;
    keys.forEach((key, index) => { if (previous[index] === undefined) delete process.env[key]; else process.env[key] = previous[index]; });
  }
});

test("research timestamp wording never implies independent retailer verification", async ({ page }) => {
  await fixture(page);
  const job = "11111111-1111-4111-8111-111111111111";
  await page.route("**/api/research", route => route.fulfill({ json: [{ id: job, query: "Old snippet report", status: "AwaitingSelection", openIssues: 1 }] }));
  await page.route(`**/api/research/${job}`, route => route.fulfill({ json: { id: job, query: "Old snippet report", candidates: [{
    id: "candidate", validation: "AcceptedUnverified", selectedProductId: 21, comparableUnitPrice: 0.2, unitBasis: "100 mL",
    report: { retailer: "coles", url: productUrl, identity: { name: "Fixture Milk 2L", packSize: 2, packUnit: "L" },
      price: 4, currency: "AUD", observedAt: checked, evidence: "Search snippet: price date unknown.", match: "uncertain" }
  }], issues: [] } }));
  await page.reload();
  await page.getByRole("button", { name: "Old snippet report", exact: true }).click();
  await expect(page.getByText(/AI report timestamp:/)).toBeVisible();
  await expect(page.getByText(/not an independent verification/)).toBeVisible();
  await expect(page.getByText(/^Observed /)).toHaveCount(0);
  await expect(page.getByText("$4.00 reported, unverified", { exact: true })).toBeVisible();
  await expect(page.getByText(/AUD 4.00/)).toHaveCount(0);
});
