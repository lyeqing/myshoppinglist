import { expect, test, type Page } from "@playwright/test";
import { adminCookie, adminSessionServer } from "./admin-session-fixture";
let stop: () => Promise<void>;
test.beforeAll(async () => { stop = await adminSessionServer(); });
test.afterAll(async () => { await stop(); });
test.beforeEach(async ({ page }) => { await adminCookie(page); });
async function openAccount(page: Page, id: number, tab?: string) {
  await page.getByRole("button", { name: "View account " + id, exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  if (tab) await page.getByRole("tab", { name: tab, exact: true }).click();
}

test("administrator reviews evidence and explicitly saves account restrictions", async ({ page }) => {
  let account = { id: 10, email: "customer@example.test", displayName: "Customer", isPaid: false, isActive: true,
    contributionBlocked: false, contributionEnabled: true, restrictionReason: null as string | null, updatedDate: "2026-10-01T00:00:00Z" };
  let submitted: Record<string, unknown> | null = null;
  await page.route("**/api/admin/accounts**", async route => {
    const request = route.request();
    if (request.method() === "PUT") {
      submitted = request.postDataJSON();
      account = { ...account, isPaid: true, contributionBlocked: true, updatedDate: "2026-10-04T00:00:00Z" };
      await route.fulfill({ status: 204 });
    } else if (new URL(request.url()).pathname.endsWith("/review")) {
      await route.fulfill({ json: { observations: [{ id: 1, source: "SharedCustomer", url: "https://www.coles.com.au/product/123", outcome: "invalid_product_evidence", receivedAt: "2026-10-04", extensionVersion: "0.2.0" }], actions: [] } });
    } else await route.fulfill({ json: { items: [{ ...account, listCount: 2, savedItemCount: 3 }], total: 1, page: 1, pageSize: 25, totalPages: 1 } });
  });
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Accounts", exact: true })).toBeVisible();
  await openAccount(page, 10, "History");
  await expect(page.getByText(/invalid_product_evidence/)).toBeVisible();
  await page.getByRole("tab", { name: "Access", exact: true }).click();
  await page.getByLabel("Paid / complimentary entitlement").check();
  await page.getByLabel("Block contributions").check();
  await expect(page.getByRole("button", { name: "Review changes" })).toBeDisabled();
  await page.getByLabel("Review reason").fill("Repeated manipulated prices reviewed; retain shopping access");
  await page.getByRole("button", { name: "Review changes" }).click();
  expect(submitted).toBeNull();
  await page.getByRole("button", { name: "Confirm changes" }).click();
  await expect.poll(() => submitted).toMatchObject({ isPaid: true, contributionBlocked: true, isActive: true, expectedUpdatedDate: "2026-10-01T00:00:00Z" });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await openAccount(page, 10, "Access");
  await expect(page.getByLabel("Paid / complimentary entitlement")).toBeChecked();
});

test("unauthorized visitors see an error without account data", async ({ page }) => {
  await page.route("**/api/admin/accounts**", route => route.fulfill({ status: 403, json: { title: "Access denied." } }));
  await page.goto("/admin");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Access denied.");
  await expect(page.getByLabel("Paid / complimentary entitlement")).toHaveCount(0);
});

const customer = (id: number) => ({ id, email: `customer${String(id).padStart(3, "0")}@example.test`, displayName: `Customer ${id}`,
  isPaid: true, isTrial: false, isActive: true, contributionBlocked: false, contributionEnabled: true, restrictionReason: null,
  updatedDate: "2026-10-01T00:00:00Z", listCount: 2, savedItemCount: 5 });
const usage = { accountId: 1, checkedAt: "2026-11-28T00:00:00Z", currentLists: 2, archivedLists: 1, savedItemRecords: 5,
  lastSessionContact: null, activeSessions: 1, linkedExtensionDevices: 0,
  windows: [7, 30].map(days => ({ days, from: "2026-10-29T00:00:00Z", savedItemRecords: 3, importsQueued: 1,
    importsProcessing: 0, importsCompleted: 2, importsPartial: 0, importsFailed: 1, importsCancelled: 0 })) };

test("search sorting and page controls persist after a reviewed edit", async ({ page }) => {
  const accounts = Array.from({ length: 32 }, (_, i) => customer(i + 1));
  const queries: URLSearchParams[] = [];
  await page.route("**/api/admin/accounts**", async route => {
    const url = new URL(route.request().url());
    if (route.request().method() === "PUT") {
      const id = Number(url.pathname.split("/").pop());
      accounts[id - 1] = { ...accounts[id - 1], ...route.request().postDataJSON(), updatedDate: "2026-11-28T00:00:00Z" };
      return route.fulfill({ status: 204 });
    }
    const q = url.searchParams; queries.push(new URLSearchParams(q));
    const filtered = accounts.filter(a => a.displayName.toLowerCase().includes((q.get("search") || "").toLowerCase()));
    const pageNumber = Number(q.get("page") || 1), size = Number(q.get("pageSize") || 25);
    return route.fulfill({ json: { items: filtered.slice((pageNumber - 1) * size, pageNumber * size), total: filtered.length,
      page: pageNumber, pageSize: size, totalPages: Math.max(1, Math.ceil(filtered.length / size)) } });
  });
  await page.goto("/admin");
  await expect(page.getByRole("navigation", { name: "Account pagination" })).toContainText("of 32 accounts");
  await page.getByLabel("Search accounts").fill("Customer");
  await page.getByLabel("Account state", { exact: true }).selectOption("paid");
  await page.getByLabel("Sort by").selectOption("email");
  await page.getByLabel("Order", { exact: true }).selectOption("asc");
  await page.getByLabel("Accounts per page").selectOption("10");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page.getByRole("button", { name: "View account 1", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByRole("button", { name: "View account 11", exact: true })).toBeVisible();
  await openAccount(page, 11, "Access");
  await page.getByLabel("Block contributions").check();
  await page.getByLabel("Review reason").first().fill("Reviewed fixture only");
  await page.getByRole("button", { name: "Review changes" }).first().click();
  const queriesBeforeSave = queries.length;
  await page.getByRole("button", { name: "Confirm changes" }).click();
  await expect.poll(() => queries.length).toBeGreaterThan(queriesBeforeSave);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await openAccount(page, 11, "Access");
  await expect(page.getByLabel("Block contributions")).toBeChecked();
  await page.getByRole("button", { name: "Close account details" }).click();
  expect(Object.fromEntries(queries.at(-1)!)).toMatchObject({ page: "2", pageSize: "10", search: "Customer", state: "paid", sort: "email", direction: "asc" });
  await page.getByRole("button", { name: "Reset filters" }).click();
  await expect(page.getByLabel("Search accounts")).toHaveValue("");
  await expect(page.getByRole("navigation", { name: "Account pagination" })).toContainText("Page 1 of 2");
  await expect(page.getByRole("button", { name: "Previous page" })).toBeDisabled();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByRole("button", { name: "Next page" })).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("usage details retry safely and distinguish seven and thirty day records", async ({ page }) => {
  let attempts = 0;
  await page.route("**/api/admin/accounts**", route => {
    if (new URL(route.request().url()).pathname.endsWith("/usage")) {
      attempts++;
      return attempts === 1 ? route.fulfill({ status: 503, json: { title: "Usage temporarily unavailable" } }) : route.fulfill({ json: usage });
    }
    return route.fulfill({ json: { items: [customer(1)], total: 1, page: 1, pageSize: 25, totalPages: 1 } });
  });
  await page.goto("/admin");
  await openAccount(page, 1, "Usage");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("The service is temporarily unavailable");
  await page.getByRole("button", { name: "Retry usage" }).click();
  await expect(page.getByRole("columnheader", { name: "Last 7 days", exact: true })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Last 30 days", exact: true })).toBeVisible();
  await expect(page.getByRole("tabpanel", { name: "Usage", exact: true }).getByText("Not recorded", { exact: true })).toBeVisible();
  await page.getByText("How these figures are counted", { exact: true }).click();
  await expect(page.getByText(/Counts reflect stored records/)).toBeVisible();
  await page.getByRole("button", { name: "Close account details" }).click();
  await expect(page.getByRole("columnheader", { name: "Last 7 days", exact: true })).toHaveCount(0);
});

test("account loading offers retry and an empty result has no enabled page navigation", async ({ page }) => {
  let fail = true;
  await page.route("**/api/admin/accounts**", route => {
    if (fail) return route.fulfill({ status: 503, json: { title: "Accounts temporarily unavailable" } });
    return route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 25, totalPages: 1 } });
  });
  await page.goto("/admin");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("The service is temporarily unavailable");
  fail = false;
  await page.getByRole("button", { name: "Retry accounts" }).click();
  await expect(page.getByText("No matching accounts.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Previous page" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Next page" })).toBeDisabled();
});

test("session changes discard private usage including late responses", async ({ page }) => {
  let release: () => void = () => {};
  let started: () => void = () => {};
  const requested = new Promise<void>(resolve => { started = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  let changed = false;
  await page.route("**/api/admin/accounts**", async route => {
    if (new URL(route.request().url()).pathname.endsWith("/usage")) {
      started(); await gate; return route.fulfill({ json: { ...usage, savedItemRecords: 987654 } });
    }
    return route.fulfill({ json: { items: [customer(changed ? 2 : 1)], total: 1, page: 1, pageSize: 25, totalPages: 1 } });
  });
  await page.goto("/admin");
  await openAccount(page, 1, "Usage"); await requested;
  changed = true;
  await page.evaluate(() => window.dispatchEvent(new Event("myshoppinglist-session-changed")));
  await expect(page.getByRole("button", { name: "View account 2", exact: true })).toBeVisible();
  release();
  await expect(page.getByText("987654", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("server rendered admin layout denies a missing or unapproved session", async ({ page, context }) => {
  await context.clearCookies();
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Administrator access required" })).toBeVisible();
  await context.addCookies([{ name: "myshoppinglist_session", value: "b".repeat(64), url: "http://127.0.0.1:3001", httpOnly: true, sameSite: "Lax" }]);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Administrator access required" })).toBeVisible();
  await expect(page.getByLabel("Search accounts")).toHaveCount(0);
});


test("losing administrator access during a usage request clears private account data", async ({ page }) => {
  await page.route("**/api/admin/accounts**", route => {
    if (new URL(route.request().url()).pathname.endsWith("/usage")) return route.fulfill({ status: 403, json: { title: "Administrator access required." } });
    return route.fulfill({ json: { items: [customer(1)], total: 1, page: 1, pageSize: 25, totalPages: 1 } });
  });
  await page.goto("/admin");
  await openAccount(page, 1, "Usage");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Administrator access required.");
  await expect(page.getByRole("button", { name: "View account 1", exact: true })).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByLabel("Paid / complimentary entitlement")).toHaveCount(0);
});

test("details drawer supports keyboard navigation, focus return and discarding edits", async ({ page }) => {
  await page.route("**/api/admin/accounts**", route => {
    if (new URL(route.request().url()).pathname.endsWith("/review")) return route.fulfill({ json: { observations: [], actions: [] } });
    return route.fulfill({ json: { items: [customer(1), customer(2)], total: 2, page: 1, pageSize: 25, totalPages: 1 } });
  });
  await page.goto("/admin");
  await expect(page.getByLabel("Review reason")).toHaveCount(0);
  const opener = page.getByRole("button", { name: "View account 1", exact: true });
  await opener.focus(); await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await page.getByRole("tab", { name: "Overview", exact: true }).focus();
  await page.keyboard.press("End");
  await expect(page.getByRole("tab", { name: "History", exact: true })).toBeFocused();
  await page.getByRole("tab", { name: "Access", exact: true }).click();
  await page.getByLabel("Block contributions").check();
  await page.getByRole("tab", { name: "Overview", exact: true }).click();
  await page.getByRole("tab", { name: "Access", exact: true }).click();
  await expect(page.getByLabel("Block contributions")).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(dialog.getByText("Discard unsaved changes?", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Keep editing" }).click();
  await expect(page.getByLabel("Block contributions")).toBeChecked();
  await page.getByRole("button", { name: "Close account details" }).click();
  await page.getByRole("button", { name: "Discard changes", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  await openAccount(page, 2, "Access");
  await expect(page.getByLabel("Block contributions")).not.toBeChecked();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});
test("account list and selected details have clean responsive layouts", async ({ page }, info) => {
  const names = ["Olivia Chen", "James Wilson", "Amelia Taylor", "Noah Williams", "Charlotte Martin", "Leo Anderson"];
  const accounts = names.map((name, i) => ({ ...customer(i + 1), displayName: name, email: name.toLowerCase().replaceAll(" ", ".") + "@example.test",
    isPaid: i === 0 || i === 3, isTrial: i === 4, isActive: i !== 5, listCount: i + 1, savedItemCount: (i + 1) * 7,
    createdDate: "2026-11-01T00:00:00Z", lastSessionContact: i === 4 ? null : "2026-11-27T02:00:00Z" }));
  await page.route("**/api/admin/accounts**", route => {
    if (new URL(route.request().url()).pathname.endsWith("/usage")) return route.fulfill({ json: usage });
    return route.fulfill({ json: { items: accounts, total: accounts.length, page: 1, pageSize: 25, totalPages: 1 } });
  });
  await page.goto("/admin");
  await expect(page.getByRole("button", { name: "View account 1", exact: true })).toBeVisible();
  await expect(page.getByLabel("Review reason")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("accounts.png"), fullPage: true });
  await openAccount(page, 1, "Usage");
  await expect(page.getByRole("columnheader", { name: "Last 7 days", exact: true })).toBeVisible();
  expect(await page.getByRole("dialog").evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("account-usage.png"), fullPage: false });
  await page.getByRole("tab", { name: "Access", exact: true }).click();
  await expect(page.getByLabel("Review reason")).toBeVisible();
  await page.screenshot({ path: info.outputPath("account-access.png"), fullPage: false });
});

for (const path of ["/admin", "/superadmin"]) {
  test(`${path} exposes a real sign-in form directly when signed out`, async ({ page, context }) => {
    await context.clearCookies();
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Administrator access required", exact: true })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Email", exact: true })).toBeVisible();
    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
    await page.getByRole("textbox", { name: "Email", exact: true }).fill("admin@example.test");
    await page.getByLabel("Password", { exact: true }).fill("Wrong-Fixture9!");
    await page.route("**/api/auth/login", route => route.fulfill({ status: 401, json: {} }));
    await page.getByRole("button", { name: "Sign in to my account", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "The email or password is incorrect." })).toBeVisible();
    await expect(page.getByLabel("Search accounts")).toHaveCount(0);
  });
}
test("administrator sign-in refreshes the current protected route without another-tab navigation", async ({ page, context }) => {
  await context.clearCookies();
  await page.route("**/api/admin/accounts/query**", route => route.fulfill({ json: { items: [customer(1)], total: 1, page: 1, pageSize: 25, totalPages: 1 } }));
  await page.route("**/api/auth/login", async route => {
    await adminCookie(page);
    await route.fulfill({ json: { account: { id: 1, displayName: "Fixture admin", isTrial: false }, shoppingListId: 1, sessionExpiresDate: "2099-01-01T00:00:00Z" } });
  });
  await page.goto("/admin");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("admin@example.test");
  await page.getByLabel("Password", { exact: true }).fill("Fixture-Password9!");
  await page.getByRole("button", { name: "Sign in to my account", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Accounts", exact: true })).toBeVisible();
  await expect(page.getByLabel("Search accounts")).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/admin");
});

test("a local session change also rechecks the server-side administrator boundary", async ({ page, context }) => {
  await page.route("**/api/admin/accounts/query**", route => route.fulfill({ json: { items: [customer(1)], total: 1, page: 1, pageSize: 25, totalPages: 1 } }));
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Accounts", exact: true })).toBeVisible();
  await context.clearCookies();
  await page.evaluate(() => window.dispatchEvent(new Event("myshoppinglist-session-changed")));
  await expect(page.getByRole("textbox", { name: "Email", exact: true })).toBeVisible();
  await expect(page.getByLabel("Search accounts")).toHaveCount(0);
});
