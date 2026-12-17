import { expect as baseExpect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test.use({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined });

test.beforeAll(() => {
  if (process.env.MYSHOPPINGLIST_RESEARCH_BROWSER !== "1")
    throw new Error(
      "Start an owned API on 127.0.0.1:5499 using an explicitly disposable migrated database, then set MYSHOPPINGLIST_RESEARCH_BROWSER=1.",
    );
});
const expect = baseExpect.configure({ timeout: 15000 });
const headers = { "X-MyShoppingList-Request": "1" };

test("registration, login and research import work through the UI with the real API", async ({ page, context }) => {
  const email = `ui-journey-${randomUUID()}@example.test`;
  const password = "Disposable-UI-Research9!";
  const name = "UI research shopper";
  await page.goto("/");
  await expect(page.locator("header")).toContainText("Guest · Not signed in");
  await page.getByRole("button", { name: "Create an account", exact: true }).click();
  await page.getByLabel("Display name", { exact: true }).fill(name);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  const registered = page.waitForResponse(response => response.url().endsWith("/api/auth/register") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  const registration = await registered;
  expect(registration.ok(), await registration.text()).toBe(true);
  const session = await registration.json();
  await expect(page.getByRole("group", { name: `Signed in as ${name}`, exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.cookie)).not.toContain("myshoppinglist_session");
  await page.reload();
  await expect(page.getByRole("group", { name: `Signed in as ${name}`, exact: true })).toBeVisible();
  await page.locator("header").getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.locator("header")).toContainText("Guest · Not signed in");
  await page.locator("header").getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("Incorrect-Password9!");
  await page.getByRole("button", { name: "Sign in to my account", exact: true }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("The email or password is incorrect.");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in to my account", exact: true }).click();
  await expect(page.getByRole("group", { name: `Signed in as ${name}`, exact: true })).toBeVisible();
  const identity = await context.request.get("/api/auth/me");
  expect(identity.ok()).toBe(true);
  expect((await identity.json()).account.id).toBe(session.account.id);

  await page.getByRole("link", { name: "Research products", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Research products", exact: true })).toBeVisible();
  await page.getByLabel("Product or shopping request").fill("UI research fixture");
  await expect(page.getByRole("combobox", { name: "Shopping list", exact: true })).toHaveValue(String(session.shoppingListId));
  await page.getByRole("combobox", { name: "Shopping list", exact: true }).selectOption(String(session.shoppingListId));
  await page.getByLabel("Package quantity", { exact: true }).fill("3");
  let submissions = 0;
  page.on("request", request => {
    if (new URL(request.url()).pathname === "/api/research" && request.method() === "POST") submissions++;
  });
  await page.getByRole("button", { name: "Prepare AI request", exact: true }).click();
  await expect(page.getByLabel("Prepared research request")).toHaveValue(/UI research fixture/);
  expect(submissions).toBe(0);
  const instructions = await context.request.get("/api/research/instructions");
  expect(instructions.ok()).toBe(true);
  const workflow = await instructions.json();
  const response = {
    query: "UI research fixture", workflowVersion: workflow.version,
    candidates: [{ key: "ui-fixture", retailer: "coles", url: "https://www.coles.com.au/product/kleenex-tissue-12345",
      identity: { name: "Kleenex UI fixture 12 rolls", brand: "Kleenex", packQuantity: 12 },
      evidence: "Synthetic UI fixture: 12 rolls, 180 sheets per roll, 3 ply. Not a live retailer price.",
      observedAt: new Date(Date.now() - 60000).toISOString(), price: 10, currency: "AUD", priceScope: "Unknown", match: "uncertain",
      tissue: { rolls: 12, sheetsPerRoll: 180, ply: 3 } }], issues: [],
  };
  await page.getByText("Import a response from an AI app that cannot submit").click();
  await page.getByLabel("AI research response").fill(JSON.stringify(response));
  await page.getByRole("button", { name: "Import for review", exact: true }).click();
  await expect(page.locator("main").getByRole("status")).toContainText("Research imported.");
  await expect(page.getByRole("heading", { name: "Kleenex UI fixture 12 rolls", exact: true })).toBeVisible();
  await expect(page.getByText("$10.00 AI-found price", { exact: true })).toBeVisible();
  const itemsUrl = `/api/shopping-lists/${session.shoppingListId}/items`;
  const beforeSelection = await context.request.get(itemsUrl);
  expect(beforeSelection.ok()).toBe(true);
  expect((await beforeSelection.json()).items).toHaveLength(0);
  await page.getByRole("button", { name: "Choose and add to list", exact: true }).click();
  await expect(page.locator("main").getByRole("status").filter({ hasText: "Your selected product was added" })).toBeVisible();
  const selected = await context.request.get(itemsUrl);
  expect(selected.ok()).toBe(true);
  const items = (await selected.json()).items;
  expect(items).toHaveLength(1);
  expect(items[0].quantity).toBe(3);
  await page.getByRole("button", { name: "Choose and add to list", exact: true }).click();
  await expect(page.locator("main").getByRole("status")).toContainText("This selection was already saved. Your list was kept unchanged.");
  expect((await (await context.request.get(itemsUrl)).json()).items).toHaveLength(1);
  const plan = await context.request.get(`/api/shopping-lists/${session.shoppingListId}/plan`);
  expect(plan.ok()).toBe(true);
  const totals = await plan.json();
  expect(totals.lowest.pricedCount).toBe(1);
  expect(totals.lowest.subtotal).toBe(30);
  await page.goto("/");
  const requestGroup = page.getByRole("region", { name: `Shopping request: ${response.query}`, exact: true });
  await requestGroup.locator("summary").first().click();
  const card = requestGroup.getByRole("article");
  await expect(card).toContainText("Kleenex UI fixture 12 rolls");
  await expect(card.getByLabel("Item quantity", { exact: true })).toHaveText("3");
  await expect(card.getByRole("region", { name: "AI-reported prices", exact: true })).toContainText("$10.00 reported per package");
  await expect(card).toContainText("AI-found price · Chosen for your shopping total");
  await expect(card.getByRole("link", { name: "Review coles source" })).toHaveAttribute("href", response.candidates[0].url);

  await page.reload();
  await requestGroup.locator("summary").first().click();
  await expect(card.getByLabel("Item quantity", { exact: true })).toHaveText("3");
  const list = page.getByRole("region", { name: "Editable shopping list" });
  await expect(list.getByRole("link", { name: "Research products", exact: true })).toHaveAttribute("href", `/research?listId=${session.shoppingListId}`);
  await expect(page.locator('a[href="/extension"]')).toHaveCount(0);
  await list.getByText("Comparison options", { exact: true }).click();
  const comparisons = list.getByRole("region", { name: "Comparison options", exact: true });
  await expect(comparisons.getByRole("checkbox", { name: "Show different package sizes", exact: true })).toBeVisible();
  await expect(comparisons.getByRole("link", { name: "AI research", exact: true })).toHaveAttribute("href", "/research");
  await expect(comparisons).toContainText("Changing these options does not start research.");
  await expect(page.locator("main")).not.toContainText(/Chrome extension/i);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await page.screenshot({ path: test.info().outputPath("ui-account-and-research.png"), fullPage: true });
});

test("real website gateway, research review, customer selection and quantity work without an extension", async ({
  page,
  context,
}) => {
  const registered = await context.request.post("/api/auth/register", {
    headers,
    data: {
      email: `research-${randomUUID()}@example.test`,
      password: "Research-Browser-Fixture9!",
      displayName: "Research shopper",
    },
  });
  expect(registered.ok()).toBe(true);
  const session = await registered.json();
  const workflow = await (
    await context.request.get("/api/research/instructions")
  ).json();
  const submitted = await context.request.post("/api/research", {
    headers,
    data: {
      requestId: randomUUID(),
      query: "Kleenex toilet tissue",
      workflowVersion: workflow.version,
      candidates: [
        {
          key: "fixture-tissue",
          retailer: "coles",
          url: "https://www.coles.com.au/product/kleenex-tissue-12345",
          identity: {
            name: "Kleenex tissue fixture 12 rolls",
            brand: "Kleenex",
            packQuantity: 12,
          },
          evidence:
            "Synthetic browser fixture: 12 rolls, 180 sheets per roll, 3 ply. Not a live price.",
          observedAt: new Date(Date.now() - 60000).toISOString(),
          price: 10,
          currency: "AUD",
          priceScope: "Unknown",
          match: "uncertain",
          tissue: { rolls: 12, sheetsPerRoll: 180, ply: 3 },
        },
      ],
      issues: [
        {
          retailer: "woolworths",
          code: "retailer_inaccessible",
          detail: "Synthetic blocked retailer outcome. No price was invented.",
        },
      ],
    },
  });
  expect(submitted.ok(), await submitted.text()).toBe(true);
  await page.goto(`/research?listId=${session.shoppingListId}`);
  await expect(
    page.getByRole("heading", { name: "Research products", exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("Product or shopping request")
    .fill("Kleenex toilet tissue");
  await page.getByLabel("Package quantity").fill("3");
  await page
    .getByRole("button", { name: "Prepare AI request", exact: true })
    .click();
  await expect(page.getByLabel("Prepared research request")).toHaveValue(
    /Kleenex toilet tissue/,
  );
  await expect(
    page.getByText("These links open the AI app.", { exact: false }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Kleenex toilet tissue", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Kleenex tissue fixture 12 rolls",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByText("$10.00 AI-found price", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Synthetic blocked retailer outcome.", { exact: false }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Choose and add to list", exact: true })
    .click();
  await expect(page.getByRole("status").filter({ hasText: /Your selected product was added|Item saved without a retailer price|Research imported|This selection was already saved/ })).toContainText(
    "Your selected product was added",
  );
  const items = await (
    await context.request.get(
      `/api/shopping-lists/${session.shoppingListId}/items`,
    )
  ).json();
  expect(items.items).toHaveLength(1);
  expect(items.items[0].quantity).toBe(3);
  await page
    .getByRole("button", { name: "Choose and add to list", exact: true })
    .click();
  expect(
    (
      await (
        await context.request.get(
          `/api/shopping-lists/${session.shoppingListId}/items`,
        )
      ).json()
    ).items,
  ).toHaveLength(1);
  await page
    .getByRole("button", { name: "Find prices needing research" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Prices needing research", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(/No eligible refresh targets were found/),
  ).toBeVisible();
  const issue = page
    .getByRole("article")
    .filter({ hasText: "Synthetic blocked retailer outcome." });
  await issue
    .getByLabel("Action taken or remaining limitation")
    .fill("Could not verify the retailer price; limitation retained.");
  await issue
    .getByRole("button", { name: "Keep outcome: cannot verify" })
    .click();
  await expect(issue).toContainText("Could not verify");
  await expect(page.getByText("Product selected · 1 open issues")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBe(true);
  await page.screenshot({
    path: test.info().outputPath("research-review.png"),
    fullPage: true,
  });
  await page.goto("/");
  await page.getByRole("region", { name: /^Shopping request:/ }).locator("summary").first().click();
  const saved = page.getByRole("region", { name: "Editable shopping list" }).getByRole("article");
  await expect(saved).toContainText("Kleenex tissue fixture 12 rolls", { timeout: 15000 });
  await expect(saved.getByLabel("Item quantity", { exact: true })).toHaveText("3");
});

test("gateway limits, error recovery, manual entry and account switching preserve private state", async ({
  page,
  context,
}) => {
  const registration = await context.request.post("/api/auth/register", {
    headers,
    data: {
      email: `manual-${randomUUID()}@example.test`,
      password: "Research-Browser-Fixture9!",
      displayName: "Manual shopper",
    },
  });
  expect(registration.ok(), await registration.text()).toBe(true);
  const current = await registration.json();
  expect((await context.request.get("/api/research", { headers: { "X-MyShoppingList-Account": String(current.account.id + 1) } })).status()).toBe(409);
  expect(
    (await context.request.post("/api/research", { data: {} })).status(),
  ).toBe(403);
  expect(
    (
      await context.request.post("/api/research/unauthorized", {
        headers,
        data: {},
      })
    ).status(),
  ).toBe(404);
  expect(
    (
      await context.request.get("/api/research/refresh/1?pageSize=999")
    ).status(),
  ).toBe(400);
  await page.goto("/research");
  await expect(page.getByRole("combobox", { name: "Shopping list", exact: true })).toHaveValue("");
  await page.getByRole("combobox", { name: "Shopping list", exact: true }).selectOption(String(current.shoppingListId));
  await page
    .getByLabel("Product or shopping request")
    .fill("Unpriced pantry rice");
  await page.getByLabel("Package quantity").fill("2");
  await page.getByRole("button", { name: "Add item without a price" }).click();
  await expect(page.getByRole("status").filter({ hasText: /Your selected product was added|Item saved without a retailer price|Research imported|This selection was already saved/ })).toContainText(
    "Item saved without a retailer price",
  );
  await page
    .getByText("Import a response from an AI app that cannot submit")
    .click();
  await page.getByLabel("AI research response").fill("malformed response");
  await page.getByRole("button", { name: "Import for review" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "valid JSON object",
  );
  await context.request.post("/api/auth/logout", { headers });
  await page.evaluate(() =>
    window.dispatchEvent(new Event("myshoppinglist-session-changed")),
  );
  await expect(
    page.getByText("to keep private research and select products.", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(page.getByLabel("AI research response")).toHaveCount(0);
  await expect(page.getByLabel("Product or shopping request")).toHaveCount(0);
});


test("research list links, explicit selection and corrected issue imports preserve the intended account/list", async ({ page, context }) => {
  const registration = await context.request.post("/api/auth/register", { headers, data: {
    email: `target-${randomUUID()}@example.test`, password: "Research-Browser-Fixture9!", displayName: "Target shopper",
  } });
  expect(registration.ok()).toBe(true);
  const session = await registration.json();
  const created = await context.request.post("/api/shopping-lists", { headers, data: { name: "Intended research list" } });
  expect(created.ok()).toBe(true);
  const target = await created.json();
  await page.goto("/research");
  await expect(page.getByRole("combobox", { name: "Shopping list", exact: true })).toHaveValue("");
  await expect(page.getByRole("button", { name: "Add item without a price", exact: true })).toBeDisabled();
  await page.goto(`/research?listId=${target.id}`);
  await expect(page.getByRole("combobox", { name: "Shopping list", exact: true })).toHaveValue(String(target.id));
  const selection = await (await context.request.get("/api/account/current-list")).json();
  expect(selection.status).toBe("selection_required");
  await page.goto("/research?listId=999999999");
  await expect(page.getByRole("combobox", { name: "Shopping list", exact: true })).toHaveValue("");
  await expect(page.locator("main").getByRole("alert")).toContainText("unavailable for this account");
  await page.getByRole("combobox", { name: "Shopping list", exact: true }).selectOption(String(target.id));
  await page.getByText("Import a response from an AI app that cannot submit").click();
  const workflow = await (await context.request.get("/api/research/instructions")).json();
  const payload = { query: "Missing source price", workflowVersion: workflow.version, candidates: [],
    issues: [{ retailer: "woolworths", code: "invented_code", detail: "No price displayed." }] };
  await page.getByLabel("AI research response").fill(JSON.stringify(payload));
  await page.getByRole("button", { name: "Import for review", exact: true }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("price_unavailable");
  expect(await (await context.request.get("/api/research")).json()).toHaveLength(0);
  payload.issues[0].code = "price_unavailable";
  await page.getByLabel("AI research response").fill(JSON.stringify(payload));
  await page.getByRole("button", { name: "Import for review", exact: true }).click();
  await expect(page.locator("main").getByRole("status")).toContainText("Research imported");
  expect(await (await context.request.get("/api/research")).json()).toHaveLength(1);
  const selected = await context.request.put("/api/account/current-list", { headers, data: {
    expectedAccountId: session.account.id, shoppingListId: target.id, expectedSelectionVersion: selection.selectionVersion,
  } });
  expect(selected.ok(), await selected.text()).toBe(true);
  await page.goto("/research");
  await expect(page.getByRole("combobox", { name: "Shopping list", exact: true })).toHaveValue(String(target.id));
  await page.goto(`/?listId=${target.id}`);
  const researchLink = page.getByRole("region", { name: "Editable shopping list" }).getByRole("link", { name: "Research products", exact: true });
  await expect(researchLink).toHaveAttribute("href", `/research?listId=${target.id}`);
  await researchLink.click();
  await expect(page.getByRole("combobox", { name: "Shopping list", exact: true })).toHaveValue(String(target.id));
  await page.getByLabel("Product or shopping request").fill("Private draft");
  await context.request.post("/api/auth/logout", { headers });
  const next = await context.request.post("/api/auth/register", { headers, data: {
    email: `other-${randomUUID()}@example.test`, password: "Research-Browser-Fixture9!", displayName: "Other shopper",
  } });
  expect(next.ok()).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event("myshoppinglist-session-changed")));
  await expect(page.getByRole("combobox", { name: "Shopping list", exact: true })).toHaveValue("");
  await expect(page.getByLabel("Product or shopping request")).toHaveValue("");
  await expect(page.locator("main").getByRole("alert")).toContainText("unavailable for this account");
  await expect(page.getByRole("button", { name: "Missing source price", exact: true })).toHaveCount(0);
});

for (const adminPath of ["/admin", "/superadmin"]) {
  test(`non-administrator can switch accounts directly on ${adminPath} without gaining access`, async ({ page, context }) => {
    const email = `admin-access-fixture-${randomUUID()}@example.test`;
    const password = "Disposable-Admin-Access9!";
    const registration = await context.request.post("/api/auth/register", { headers, data: { email, password, displayName: "Ordinary research shopper" } });
    expect(registration.ok(), await registration.text()).toBe(true);
    await page.goto(adminPath);
    await expect(page.getByText("Signed in as Ordinary research shopper.", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Sign out and use another account", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Email", exact: true })).toBeVisible();
    await page.getByRole("textbox", { name: "Email", exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in to my account", exact: true }).click();
    await expect(page.getByText("Signed in as Ordinary research shopper.", { exact: true })).toBeVisible();
    await expect(page.getByText("This account cannot open this administrator page.", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Accounts", exact: true })).toHaveCount(0);
    expect(new URL(page.url()).pathname).toBe(adminPath);
  });
}

test("Find price repairs the same unpriced line and returns to its checklist", async ({ page, context }) => {
  const registration = await context.request.post("/api/auth/register", { headers, data: {
    email: `repair-${randomUUID()}@example.test`, password: "Research-Browser-Fixture9!", displayName: "Repair shopper",
  } });
  expect(registration.ok(), await registration.text()).toBe(true);
  const { shoppingListId: listId } = await registration.json();
  const name = "La Espanola Extra Virgin Olive Oil 1L";
  const generic = await context.request.post(`/api/research/generic/${listId}`, { headers, data: { name, quantity: 2 } });
  expect(generic.ok(), await generic.text()).toBe(true);
  const read = async () => (await (await context.request.get(`/api/shopping-lists/${listId}/items`)).json()).items;
  const [before] = await read();
  await page.goto(`/in-store?listId=${listId}`);
  await expect(page.getByLabel("Shopping summary")).toContainText("No prices available");
  await page.getByRole("link", {name: "Find price"}).click();
  await expect(page.getByLabel("Product or shopping request")).toHaveValue(name);
  await expect(page.getByLabel("Package quantity")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Add item without a price" })).toHaveCount(0);
  const workflow = await (await context.request.get("/api/research/instructions")).json();
  await page.getByText("Import a response from an AI app that cannot submit").click();
  await page.getByLabel("AI research response").fill(JSON.stringify({
    query: name, workflowVersion: workflow.version, issues: [],
    candidates: [{ key: "fixture", retailer: "coles", url: "https://www.coles.com.au/product/olive-oil-123456",
      identity: { name, packSize: 1, packUnit: "L" }, evidence: "Synthetic olive oil fixture AUD 13",
      observedAt: new Date(Date.now() - 60000).toISOString(), price: 13, currency: "AUD", match: "uncertain" }],
  }));
  await page.getByRole("button", { name: "Import for review" }).click();
  await page.getByRole("button", { name: "Save price for this exact item" }).click();
  await expect(page.getByText(/AI estimate saved/)).toBeVisible();
  await page.getByRole("link", { name: "Back to checklist" }).click();
  await expect(page.getByLabel("Shopping summary")).toContainText("$26.00");
  await expect(page.getByText("AI estimate", {exact:true})).toBeVisible();
  expect(await read()).toEqual([expect.objectContaining({ id: before.id, quantity: 2 })]);
});
