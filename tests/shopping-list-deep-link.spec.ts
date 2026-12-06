import { expect, test, type Page } from "@playwright/test";

async function fixture(page: Page, signedIn = true) {
  let account = 1;
  let targetAvailable = true;
  const plans: string[] = [];
  const writes: string[] = [];
  const session = () => ({ account: { id: account, displayName: `Shopper ${account}`, email: `shopper${account}@example.test`, isTrial: false, isPaid: true },
    shoppingListId: account === 1 ? 1 : 3, currentShoppingListId: account === 1 ? 1 : 3, sessionExpiresDate: "2099-01-01T00:00:00Z" });
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (!["GET", "HEAD"].includes(method)) writes.push(path);
    if (path.endsWith("/auth/me")) return route.fulfill(signedIn ? { json: session() } : { status: 401, json: { title: "Sign in" } });
    if (path.endsWith("/auth/login")) { signedIn = true; return route.fulfill({ json: session() }); }
    if (path.endsWith("/auth/social/providers")) return route.fulfill({ json: [] });
    if (path.endsWith("/manage")) return route.fulfill({ json: { isPaid: true, limit: 5,
      lists: (account === 1 ? [1, ...(targetAvailable ? [2] : [])] : [3]).map(id => ({ id, name: `List ${id}`, createdDate: "2026-11-01T00:00:00Z", updatedDate: "2026-11-01T00:00:00Z" })) } });
    if (path.endsWith("/plan")) {
      plans.push(path);
      return route.fulfill({ json: { id: Number(path.split("/")[3]), name: "List", items: [], lowest: { subtotal: 0, pricedCount: 0, missingItems: [] }, retailers: [] } });
    }
    if (path.endsWith("/imports")) return route.fulfill({ json: { items: [], nextBeforeId: null } });
    return route.fulfill({ status: 404, json: {} });
  });
  return { plans, writes, switchAccount: () => { account = 2; }, removeTarget: () => { targetAvailable = false; } };
}

test("opens only the requested owned list, permits manual changes, and does not persist current selection", async ({ page }) => {
  const state = await fixture(page);
  await page.goto("/?listId=2");
  await expect(page.getByLabel("Selected list", { exact: true })).toHaveValue("2");
  await expect.poll(() => state.plans.length).toBeGreaterThan(0);
  expect(state.plans.every(path => path.includes("/2/"))).toBe(true);
  expect(state.writes).toEqual([]);
  await page.getByLabel("Selected list", { exact: true }).selectOption("1");
  await expect(page.getByLabel("Selected list", { exact: true })).toHaveValue("1");
  await expect(page).toHaveURL(/\/$/);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByLabel("Selected list", { exact: true })).toHaveValue("1");
  expect(state.writes).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

for (const query of ["listId=999", "listId=abc", "listId=0", "listId=9007199254740993", "listId=1&listId=2"]) {
  test(`rejects inaccessible or malformed target ${query} without showing another list`, async ({ page }) => {
    const state = await fixture(page);
    await page.goto("/?" + query);
    await expect(page.getByRole("alert").filter({ hasText: /linked list|link is invalid/ })).toBeVisible();
    await expect(page.getByLabel("Selected list", { exact: true })).toHaveValue("");
    expect(state.plans).toEqual([]);
    await page.getByLabel("Selected list", { exact: true }).selectOption("1");
    await expect(page.getByLabel("Selected list", { exact: true })).toHaveValue("1");
    await expect(page.getByText(/This linked list|This shopping-list link/)).toHaveCount(0);
  });
}

test("retains the requested list through sign-in", async ({ page }) => {
  const state = await fixture(page, false);
  await page.goto("/?listId=2");
  await page.getByRole("button", { name: "Sign in", exact: true }).first().click();
  await page.getByLabel("Email", { exact: true }).fill("shopper1@example.test");
  await page.getByLabel("Password", { exact: true }).fill("Test-password9!");
  await page.getByRole("button", { name: "Sign in to my account", exact: true }).click();
  await expect(page.getByLabel("Selected list", { exact: true })).toHaveValue("2");
  expect(state.plans.every(path => path.includes("/2/"))).toBe(true);
  expect(state.writes).toEqual(["/api/auth/login"]);
});

test("rechecks ownership after account switching", async ({ page }) => {
  const state = await fixture(page);
  await page.goto("/?listId=2");
  await expect(page.getByLabel("Selected list", { exact: true })).toHaveValue("2");
  state.switchAccount();
  await page.evaluate(() => window.dispatchEvent(new Event("myshoppinglist-session-changed")));
  await expect(page.getByText("This linked list is unavailable for this account.", { exact: false })).toBeVisible();
  await expect(page.getByLabel("Selected list", { exact: true })).toHaveValue("");
  expect(state.plans.some(path => path.includes("/3/"))).toBe(false);
  expect(state.writes).toEqual([]);
});

test("reports a linked list removed while open", async ({ page }) => {
  const state = await fixture(page);
  await page.goto("/?listId=2");
  await expect(page.getByLabel("Selected list", { exact: true })).toHaveValue("2");
  state.removeTarget();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText("This linked list is no longer active.", { exact: false })).toBeVisible();
  await expect(page.getByLabel("Selected list", { exact: true })).toHaveValue("");
});
