import { test, expect } from "@playwright/test";

test("purchasing the final item returns to active lists after automatic archiving", async ({
  page,
}) => {
  let archived = false;
  const product = row(1, "Last item", 2, 3);
  await page.route("**/api/shopping-lists**", async (route) => {
    if (route.request().method() === "PUT") {
      archived = true;
      return route.fulfill({
        json: { ...product.item, isPurchased: true, listArchived: true },
      });
    }
    if (new URL(route.request().url()).pathname.endsWith("/in-store"))
      return route.fulfill({
        json: {
          id: 1,
          name: "Final shop",
          items: [product],
          retailers: shops,
          remainingCount: 1,
          baskets: [],
          splitSubtotal: 4,
          splitPricedCount: 1,
          comparableCount: 1,
          comparableSplitSubtotal: 4,
        },
      });
    return route.fulfill({
      json: archived
        ? []
        : [{ id: 1, name: "Final shop", remainingCount: 1, retailers: shops }],
    });
  });
  await page.goto("/in-store");
  await page.getByRole("button", { name: /Final shop/ }).click();
  await page.getByRole("checkbox", { name: "Purchased Last item" }).click();
  await expect(
    page.getByText(
      "All items are purchased or hidden. This list has been archived automatically.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "Purchased Last item" }),
  ).toHaveCount(0);
});
import { createInStoreStore, itemGroup } from "../src/stores/in-store-store";
import type { InStoreDetail, InStoreItem } from "../src/lib/api-types";

const shops = [
  { id: 1, name: "Coles" },
  { id: 2, name: "Woolworths" },
];

test("verified multibuy ranks by quantity total and shows applied savings in store", async ({
  page,
}) => {
  const promoted = row(1, "Bundle product", 30, 20);
  promoted.prices[0].multibuy = {
    quantity: 2,
    total: 30,
    unitPrice: 15,
    savings: 30,
  };
  promoted.prices[0].quantityPrice = {
    quantity: 2,
    total: 30,
    ordinaryTotal: 60,
    savings: 30,
    appliedBundles: 1,
    remainingQuantity: 0,
  };
  const items = [row(2, "Other cheaper", 5, 3), promoted];
  await page.route("**/api/shopping-lists**", (route) =>
    route.fulfill({
      json: route.request().url().endsWith("in-store")
        ? {
            id: 1,
            name: "Promotion shop",
            retailers: shops,
            items,
            remainingCount: 2,
            baskets: [],
            splitSubtotal: 36,
            splitPricedCount: 2,
            comparableCount: 2,
            comparableSplitSubtotal: 36,
          }
        : [
            {
              id: 1,
              name: "Promotion shop",
              remainingCount: 2,
              retailers: shops,
            },
          ],
    }),
  );
  await page.goto("/in-store");
  await page.getByLabel("Where are you shopping?").selectOption("1");
  await page.getByRole("button", { name: /Promotion shop/ }).click();
  await expect(page.locator("article h4")).toHaveText([
    "Bundle product",
    "Other cheaper",
  ]);
  const card = page.locator("article").filter({ hasText: "Bundle product" });
  await expect(card.locator("p.text-2xl")).toContainText("$30.00");
  await expect(card).toContainText("Buy 2 for $30.00. Deal applied 1 time(s)");
  await expect(card).toContainText("save $30.00 (normally $60.00)");
  await expect(card).toContainText("Save $10.00 at Coles");
  await page.getByLabel("Where are you shopping?").selectOption("2");
  await expect(card.locator("p.text-2xl")).toContainText("$40.00");
  await expect(card).toContainText(
    "Best price at Coles: $30.00 for your quantity. Save $10.00",
  );
});
const session = {
  account: {
    id: 1,
    displayName: "Alex Smith",
    isTrial: false,
    expiresDate: null,
  },
  shoppingListId: 1,
  sessionExpiresDate: "2099-01-01T00:00:00Z",
};
test.beforeEach(async ({ page }) => {
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ json: session }),
  );
});
function row(
  id: number,
  name: string,
  coles: number | null,
  woolworths: number | null,
): InStoreItem {
  return {
    item: {
      id,
      shoppingListId: 1,
      product: {
        id,
        name,
        brand: "Brand",
        variant: null,
        packQuantity: 1,
        packSize: 500,
        packUnit: "g",
        imageUrl: null,
      },
      quantity: 2,
      notes: null,
      isPurchased: false,
      isHidden: false,
      purchasedDate: null,
      preferredShopId: null,
      addedDate: "2026-09-27T01:00:00Z",
      updatedDate: "2026-09-27T01:00:00Z",
    },
    prices: shops.map((s, i) => ({
      shopId: s.id,
      shopName: s.name,
      price: i ? woolworths : coles,
      status: (i ? woolworths : coles) === null ? "Stale price" : "Fresh",
      checkedDate: "2026-09-27T01:00:00Z",
    })),
  };
}
test("groups all four retailer cases and unknown prices", () => {
  expect(
    [
      row(1, "A", 2, 3),
      row(2, "B", 2, null),
      row(3, "C", 2, 2),
      row(4, "D", 3, 2),
      row(5, "E", null, null),
    ].map((r) => itemGroup(r, 1)),
  ).toEqual([0, 1, 2, 3, 4]);
  expect(itemGroup(row(6, "F", null, 2), 1)).toBe(4);
  expect(createInStoreStore().getState().showPurchased).toBe(false);
});

test("shop selection, basket coverage, purchase and undo work without reloading", async ({
  page,
}) => {
  const items = [
    row(4, "Other cheaper", 5, 3),
    row(3, "Equal product", 4, 4),
    row(2, "Coles only", 2, null),
    row(1, "Best at Coles", 2, 3),
  ];
  let fail = false;
  let favorite = false;
  let essential = false;
  await page.route("**/api/account/products/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() === "PUT") {
      const body = route.request().postDataJSON();
      if (body.kind === "favorite") favorite = body.selected;
      else essential = body.selected;
      return route.fulfill({ json: { productId: 1, isFavorite: favorite, isEssential: essential } });
    }
    if (path.endsWith("/preferences")) return route.fulfill({ json: items.map((row) => ({ productId: row.item.product.id, isFavorite: row.item.product.id === 1 && favorite, isEssential: row.item.product.id === 1 && essential })) });
    return route.fulfill({ status: 404 });
  });
  await page.route("**/api/shopping-lists**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() === "PUT") {
      const item = items.find(
        (r) => r.item.id === Number(path.split("/").at(-1)),
      )!.item;
      const body = route.request().postDataJSON();
      expect(body.expectedUpdatedDate).toBe(item.updatedDate);
      item.isPurchased = body.isPurchased;
      await route.fulfill({ json: item });
      return;
    }
    if (fail) {
      await route.fulfill({ status: 503, json: { title: "Offline" } });
      return;
    }
    const remaining = items.filter((r) => !r.item.isPurchased).length;
    if (path.endsWith("in-store")) {
      const detail: InStoreDetail = {
        id: 1,
        name: "Weekly shop",
        retailers: shops,
        items,
        remainingCount: remaining,
        baskets: shops.map((s) => ({
          shopId: s.id,
          shopName: s.name,
          subtotal: 20,
          pricedCount: s.id === 1 ? remaining : remaining - 1,
          comparableSubtotal: 16,
          savingsBySplitting: 2,
        })),
        splitSubtotal: 18,
        splitPricedCount: remaining,
        comparableCount: 3,
        comparableSplitSubtotal: 14,
      };
      await route.fulfill({ json: detail });
    } else
      await route.fulfill({
        json: [
          {
            id: 1,
            name: "Weekly shop",
            remainingCount: remaining,
            retailers: shops,
          },
        ],
      });
  });
  await page.goto("/in-store");
  await page.getByLabel("Where are you shopping?").selectOption("1");
  await page.getByRole("button", { name: /Weekly shop/ }).click();
  await expect(page.locator("article h4")).toHaveText([
    "Best at Coles",
    "Coles only",
    "Equal product",
    "Other cheaper",
  ]);
  await expect(page.getByLabel("Shopping summary")).toContainText("4 of 4 priced");
  await page.locator("article").filter({ hasText: "Best at Coles" }).locator("summary").click();
  await page.getByText("Compare stores", { exact: true }).click();
  await page.getByRole("button", { name: "Add Best at Coles to Favorites", exact: true }).click();
  await expect(page.getByRole("button", { name: "Remove Best at Coles from Favorites" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Add Best at Coles to Essentials", exact: true }).click();
  await expect(page.getByRole("button", { name: "Remove Best at Coles from Essentials" })).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByText("Incomplete basket — 3 of 4 items priced"),
  ).toBeVisible();
  await expect(
    page.getByText("Only Woolworths", { exact: true }).locator("../.."),
  ).toContainText("Incomplete basket");
  await page.getByRole("checkbox", { name: "Purchased Best at Coles" }).click();
  await expect(page.locator("article h4")).toHaveCount(3);
  await page.getByRole("button", { name: "Show purchased" }).click();
  await expect(
    page.getByRole("checkbox", { name: "Purchased Best at Coles" }),
  ).toBeChecked();
  await page.getByRole("checkbox", { name: "Purchased Best at Coles" }).click();
  await expect(page.getByText("4 items remaining")).toBeVisible();
  fail = true;
  await page.getByRole("button", { name: "Refresh items" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  fail = false;
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
});

test("saved ALDI observations can be selected in store with quantity totals and honest coverage", async ({
  page,
}, info) => {
  const aldi = { id: 3, name: "ALDI" };
  const retailers = [aldi, ...shops];
  const product = row(1, "A2 Full Cream Milk 2L", null, null);
  product.item.product = {
    ...product.item.product,
    brand: "A2 THE A2 MILK COMPANY",
    packSize: 2000,
    packUnit: "mL",
  };
  const observed = new Date().toISOString();
  product.prices = [
    {
      shopId: aldi.id,
      shopName: aldi.name,
      price: 7.29,
      status: "Fresh",
      checkedDate: observed,
      observation: {
        sourceType: "BrowserExtension",
        priceScope: "Unknown",
        sourceUrl: null,
      },
    },
  ];
  const unpriced = row(2, "Unpriced product", null, null);
  unpriced.prices = [];
  await page.route("**/api/account/products/preferences?**", (route) =>
    route.fulfill({
      json: [product, unpriced].map((row) => ({
        productId: row.item.product.id,
        isFavorite: false,
        isEssential: false,
      })),
    }),
  );
  await page.route("**/api/shopping-lists**", (route) =>
    route.fulfill({
      json: new URL(route.request().url()).pathname.endsWith("/in-store")
        ? {
            id: 1,
            name: "ALDI shop",
            retailers,
            items: [product, unpriced],
            remainingCount: 2,
            baskets: [
              {
                shopId: aldi.id,
                shopName: aldi.name,
                subtotal: 14.58,
                pricedCount: 1,
                comparableSubtotal: 0,
                savingsBySplitting: 0,
              },
            ],
            splitSubtotal: 14.58,
            splitPricedCount: 1,
            comparableCount: 0,
            comparableSplitSubtotal: 0,
          }
        : [{ id: 1, name: "ALDI shop", remainingCount: 2, retailers }],
    }),
  );
  await page.goto("/in-store");
  await page
    .getByLabel("Where are you shopping?")
    .selectOption(String(aldi.id));
  await page.getByRole("button", { name: /ALDI shop/ }).click();
  await expect(page.getByLabel("Where are you shopping?")).toHaveValue(
    String(aldi.id),
  );
  const card = page
    .locator("article")
    .filter({ hasText: "A2 Full Cream Milk 2L" });
  await expect(card.locator("p.text-2xl")).toContainText("$14.58");
  await expect(card).toContainText("$7.29");
  await expect(card).toContainText("Observed today");
  await expect(card).toContainText("Chrome extension");
  await expect(card).toContainText("Coverage unknown — estimate");
  await expect(card).not.toContainText("Product settings are unavailable");
  await page.getByText("Compare stores", { exact: true }).click();
  await expect(
    page.getByText("Incomplete basket — 1 of 2 items priced"),
  ).toBeVisible();
  await expect(
    page.locator("article").filter({ hasText: "Unpriced product" }),
  ).toContainText("Price unavailable at ALDI");
  await expect(
    page.locator("article").filter({ hasText: "Unpriced product" }),
  ).toContainText("No saved exact match at this retailer.");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await card.screenshot({
    path: `test-results/${info.project.name}-aldi-in-store.png`,
  });
});

test("unauthenticated visitors are offered sign in", async ({ page }) => {
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ status: 401, json: {} }),
  );
  await page.route("**/api/shopping-lists", (route) =>
    route.fulfill({ status: 401, json: {} }),
  );
  await page.goto("/in-store");
  await expect(
    page.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeVisible();
});

test("in-store sign in shows identity and sign out clears private lists", async ({
  page,
}) => {
  let authenticated = false;
  await page.route("**/api/auth/*", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("login")) authenticated = true;
    if (path.endsWith("logout")) {
      authenticated = false;
      await route.fulfill({ status: 204 });
      return;
    }
    await route.fulfill({
      status: authenticated ? 200 : 401,
      json: authenticated ? session : {},
    });
  });
  await page.route("**/api/shopping-lists", (route) =>
    route.fulfill({
      json: [
        { id: 1, name: "Private list", remainingCount: 1, retailers: shops },
      ],
    }),
  );
  await page.goto("/in-store");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByLabel("Email", { exact: true }).fill("alex@example.com");
  await page.getByLabel("Password", { exact: true }).fill("Password1!");
  await page.getByRole("button", { name: "Sign in to my account" }).click();
  await expect(
    page.getByRole("group", { name: "Signed in as Alex Smith" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Private list/ }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", { name: "My lists" }),
  ).toHaveAttribute("href", "/");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("button", { name: /Private list/ })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole("group", { name: "Signed in as Alex Smith" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeVisible();
});

test("selected retailer leads pricing and missing products are distinct from missing prices", async ({
  page,
}) => {
  const missing = row(2, "Missing product", 2, null);
  missing.prices = missing.prices.filter((p) => p.shopId === 1);
  const out = row(4, "Out of stock product", 2, null);
  out.prices[1].status = "Out of stock";
  const items = [
    missing,
    out,
    row(3, "Stale product", 2, null),
    row(1, "Compare product", 2, 5),
  ];
  await page.route("**/api/shopping-lists**", (route) =>
    route.fulfill({
      json: route.request().url().endsWith("in-store")
        ? {
            id: 1,
            name: "Weekly shop",
            retailers: shops,
            items,
            remainingCount: 4,
            baskets: [],
            splitSubtotal: 16,
            splitPricedCount: 4,
            comparableCount: 0,
            comparableSplitSubtotal: 0,
          }
        : [{ id: 1, name: "Weekly shop", remainingCount: 4, retailers: shops }],
    }),
  );
  await page.goto("/in-store");
  await page.getByLabel("Where are you shopping?").selectOption("2");
  await page.getByRole("button", { name: /Weekly shop/ }).click();
  const card = page.locator("article").filter({ hasText: "Compare product" });
  await expect(card.locator("strong").first()).toHaveText("$10.00");
  await expect(card).toContainText(
    "Best price at Coles: $4.00 for your quantity. Save $6.00 on your quantity.",
  );
  await expect(page.locator("article h4")).toHaveText([
    "Compare product",
    "Stale product",
    "Missing product",
    "Out of stock product",
  ]);
  await expect(
    page.locator("article").filter({ hasText: "Missing product" }),
  ).toContainText("No store price");
  for (const name of ["Missing product", "Out of stock product", "Stale product"]) {
    await page.locator("article").filter({ hasText: name }).locator("summary").click();
  }
  await expect(
    page.locator("article").filter({ hasText: "Missing product" }).getByText("Price unavailable at Woolworths", { exact: true }),
  ).toBeVisible();
  await expect(
    page.locator("article").filter({ hasText: "Missing product" }),
  ).toContainText("No saved exact match at this retailer.");
  await expect(
    page.getByText("Out of stock at Woolworths", { exact: true }),
  ).toBeVisible();
  await expect(
    page.locator("article").filter({ hasText: "Stale product" }).getByText("Price unavailable at Woolworths", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Where are you shopping?").selectOption("1");
  await expect(card.locator("strong").first()).toHaveText("$4.00");
});

test("alternative brands stay separate in store with keyboard access and honest stale pricing", async ({
  page,
}, info) => {
  const product = row(1, "Original coffee", 10, 12);
  const date = new Date().toISOString();
  product.brandAlternatives = [
    {
      relationship: "EquivalentDifferentBrand",
      label: "Similar product — different brand",
      product: {
        ...product.item.product,
        id: 999,
        name: "Other brand coffee 1kg",
        brand: "Other brand",
        packSize: 1,
        packUnit: "kg",
      },
      totalQuantity: 1000,
      unit: "g",
      quantityRatio: 2,
      offer: {
        shopId: 2,
        shopName: "Woolworths",
        price: 13,
        unitPrice: 1.3,
        status: "Fresh",
        checkedDate: date,
        productUrl: "https://www.woolworths.com.au/shop/productdetails/123456",
      },
      original: {
        shopId: 1,
        shopName: "Coles",
        price: 10,
        unitPrice: 2,
        status: "Fresh",
        checkedDate: date,
        productUrl: null,
      },
      unitPriceDifferencePercent: -35,
      packagePriceDifference: 3,
    },
  ];
  const before = structuredClone(product.item);
  await page.route("**/api/shopping-lists**", (route) =>
    route.fulfill({
      json: new URL(route.request().url()).pathname.endsWith("/in-store")
        ? {
            id: 1,
            name: "Brand comparison shop",
            retailers: shops,
            items: [product],
            remainingCount: 1,
            baskets: [],
            splitSubtotal: 20,
            splitPricedCount: 1,
            comparableCount: 1,
            comparableSplitSubtotal: 20,
          }
        : [
            {
              id: 1,
              name: "Brand comparison shop",
              remainingCount: 1,
              retailers: shops,
            },
          ],
    }),
  );
  await page.goto("/in-store");
  await page.getByRole("button", { name: /Brand comparison shop/ }).click();
  await page.locator("article summary").first().click();
  const section = page.getByRole("region", {
    name: "Alternative brands",
    exact: true,
  });
  await expect(section).toContainText(
    "35% less per 100 g; costs $3.00 more per package.",
  );
  await expect(section).toContainText("Similar product — different brand");
  const card = page.locator("article").filter({ hasText: "Original coffee" });
  await expect(card.locator("p.text-2xl")).toContainText("$20.00");
  const link = section.getByRole("link", {
    name: "Check this alternative at Woolworths",
    exact: true,
  });
  await link.focus();
  await expect(link).toBeFocused();
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  await page.keyboard.press("Tab");
  await expect(
    section.getByRole("link", { name: "Manage alternative-brand comparisons" }),
  ).toBeFocused();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await section.screenshot({
    path: `test-results/${info.project.name}-brand-in-store.png`,
  });
  product.brandAlternatives[0].offer.status = "Stale price";
  product.brandAlternatives[0].offer.checkedDate = "2026-01-01T00:00:00Z";
  await page.reload();
  await page.getByRole("button", { name: /Brand comparison shop/ }).click();
  await page.locator("article summary").first().click();
  await expect(section).toContainText("Stale price");
  await expect(section.getByText(/35% less/)).toHaveCount(0);
  await expect(section).toContainText(
    "A unit-price difference needs current comparable prices for both products.",
  );
  await expect(card.locator("p.text-2xl")).toContainText("$20.00");
  expect(product.item).toEqual(before);
  await section
    .getByRole("link", { name: "Manage alternative-brand comparisons" })
    .click();
  await expect(page).toHaveURL(/\/settings$/);
});


test("groups without a store choice are visible and cannot be marked purchased", async ({ page }) => {
  await page.route("**/api/shopping-lists**", async route => route.fulfill({ json: new URL(route.request().url()).pathname.endsWith("/in-store")
    ? { id: 1, name: "Pending choices", items: [], retailers: [], remainingCount: 0, baskets: [], splitSubtotal: 0, splitPricedCount: 0, comparableCount: 0, comparableSplitSubtotal: 0, pendingGroupChoiceCount: 2 }
    : [{ id: 1, name: "Pending choices", remainingCount: 0, retailers: [] }] }));
  await page.goto("/in-store"); await page.getByRole("button", { name: /Pending choices/ }).click();
  await expect(page.getByText("2 product groups need a store choice before shopping.", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "Choose your store options" })).toHaveAttribute("href", "/?listId=1");
  await expect(page.getByRole("checkbox", { name: /^Purchased / })).toHaveCount(0);
});


test("AI prices in store retain their ALDI source and report date", async ({ page }) => {
  const item = row(91, "AI spaghetti", .89, null);
  const source = "https://www.aldi.com.au/product/cucina-spaghetti-000000000000656172";
  item.prices = [{ shopId: 3, shopName: "ALDI", price: .89, status: "AI price", checkedDate: "2026-12-13T00:00:00Z",
    observation: { sourceType: "AiResearch", priceScope: "Unknown", sourceUrl: source } }];
  await page.route("**/api/shopping-lists**", async route => route.fulfill({ json: new URL(route.request().url()).pathname.endsWith("/in-store")
    ? { id: 1, name: "AI shop", items: [item], retailers: [{ id: 3, name: "ALDI" }], remainingCount: 1,
      baskets: [{ shopId: 3, shopName: "ALDI", subtotal: 1.78, pricedCount: 1, comparableSubtotal: 0, savingsBySplitting: 0 }], splitSubtotal: 1.78, splitPricedCount: 1, comparableCount: 0, comparableSplitSubtotal: 0 }
    : [{ id: 1, name: "AI shop", remainingCount: 1, retailers: [{ id: 3, name: "ALDI" }] }] }));
  await page.goto("/in-store"); await page.getByRole("button", { name: /AI shop/ }).click();
  const card = page.locator("article").filter({ hasText: "AI spaghetti" });
  await expect(card).toContainText("$1.78");
  await expect(card.getByText("AI estimate", { exact: true })).toBeVisible();
  await card.locator("summary").click();
  await expect(card).toContainText("Source: AI-found price");
  await expect(card).toContainText("AI report timestamp:");
  await expect(card.getByRole("link", { name: "View price source at ALDI (opens in a new tab)", exact: true })).toHaveAttribute("href", source);
});

test("unpriced checklist and inline store selection keep prices and counts honest", async ({ page }) => {
  const item = { ...row(5, "Olive oil 1L", null, null), prices: [], canRepairPrice: true };
  const option = row(7, "Compostable liners 22 pack", 6.5, null);
  option.prices = option.prices.slice(0, 1);
  let chosen = false;
  await page.route("**/api/shopping-lists**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/group-choice")) {
      expect(route.request().postDataJSON()).toEqual({ expectedAccountId: 1, groupId: "bags", expectedRevision: "v1", shopId: 1 });
      chosen = true;
      return route.fulfill({ json: {} });
    }
    return route.fulfill({ json: path.endsWith("/in-store") ? {
      id: 1, name: "Weekly", retailers: shops, remainingCount: chosen ? 2 : 1, items: chosen ? [item, option] : [item],
      pendingOptions: chosen ? [] : [{ ...option, researchGroup: { id: "bags", query: "Bin liners", revision: "v1" } }],
      pendingGroupChoiceCount: chosen ? 0 : 1, baskets: [{ shopId: 2, shopName: "Woolworths", pricedCount: 0, subtotal: 0 }],
      splitSubtotal: chosen ? 13 : 0, splitPricedCount: chosen ? 1 : 0, comparableCount: 0, comparableSplitSubtotal: 0,
    } : [{ id: 1, name: "Weekly", retailers: shops, remainingCount: 1 }] });
  });
  await page.goto("/in-store?listId=1");
  await expect(page.getByLabel("Shopping summary")).toContainText("No prices available");
  await expect(page.getByRole("link", {name:"Find price"})).toHaveAttribute("href", "/research?listId=1&repairItem=5");
  await page.getByText("Compare stores", { exact: true }).click();
  await expect(page.getByLabel("Basket estimates")).not.toContainText("$0.00");
  await page.getByText("Compare stores", { exact: true }).click();
  for (const width of [320,390,430,768,1280,1440]) {
    await page.setViewportSize({ width, height: 760 });
    await expect(page.getByRole("checkbox", { name: "Purchased Olive oil 1L" })).toBeInViewport();
    await expect(page.getByLabel("Shopping summary")).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.getByText("1 item needs a store choice").click();
  await page.getByText("Compostable liners 22 pack").click();
  await page.getByRole("button", {name:"Buy this option at Coles"}).press("Enter");
  await expect(page.getByLabel("Shopping summary")).toContainText("$13.00");
  await expect(page.getByLabel("Shopping summary")).toContainText("1 of 2 priced");
  await expect(page.getByRole("checkbox", {name:/Purchased /})).toHaveCount(2);
});
