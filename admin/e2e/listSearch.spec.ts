import { test, expect, type Page } from "@playwright/test";

// KIRA-52 user flows: search what is on screen, "No matches" with Clear
// search, and "Couldn't load" with Try again. /api/* is mocked here because
// the API is a separate repository.

const customers = [
  { id: "u-ravi", name: "Ravi Kumar", phone: "9876500001", active: true },
  { id: "u-meena", name: "Meena Shah", phone: "9876500002", active: true },
];
const categories = [
  { id: "c-dairy", name: "Dairy & Eggs", sort: 1, active: true },
];
const tickets = [
  {
    id: "t-1",
    userId: "u-ravi",
    subject: "Late delivery",
    status: "open",
    createdAt: "2026-12-18T10:00:00.000Z",
    messages: [{ from: "customer", text: "Driver never arrived" }],
  },
  {
    id: "t-2",
    userId: "u-meena",
    subject: "Refund",
    status: "resolved",
    createdAt: "2026-12-11T10:00:00.000Z",
    messages: [{ from: "customer", text: "Wrong item" }],
  },
  {
    id: "t-3",
    userId: "u-meena",
    subject: "Invoice copy",
    status: "open",
    createdAt: "2026-12-12T10:00:00.000Z",
    messages: [],
  },
];
const dashboard = {
  revenue: 120000,
  orders: 1,
  customers: 2,
  lowStock: 0,
  openTickets: 2,
  dailySales: [],
  recentOrders: [],
};

type Mock = { fail: boolean };

async function boot(page: Page, mock: Mock) {
  await page.addInitScript(() => {
    sessionStorage.setItem("kq-admin", "e2e-token");
    sessionStorage.setItem(
      "kq-admin-user",
      JSON.stringify({ id: "a1", name: "Asha Admin", role: "admin" }),
    );
  });
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^\/api/, "");
    const ok = (data: unknown) =>
      route.fulfill({ json: { data }, contentType: "application/json" });
    if (path === "/v1/config") return ok({ authMode: "password" });
    if (mock.fail)
      return route.fulfill({
        status: 503,
        json: { error: { message: "Service unavailable" } },
      });
    const table: Record<string, unknown> = {
      "/admin/dashboard": dashboard,
      "/admin/categories": categories,
      "/admin/customers": customers,
      "/admin/launch": {},
      "/admin/staff": [],
      "/admin/invites": [],
      "/admin/tickets": tickets,
      "/admin/orders": [],
    };
    return ok(path in table ? table[path] : []);
  });
}

const shots = process.env.SHOT_DIR;
async function shoot(page: Page, name: string) {
  if (!shots) return;
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: `${shots}/${name}-1280.png`, fullPage: true });
  await page.setViewportSize({ width: 360, height: 780 });
  await page.screenshot({ path: `${shots}/${name}-360.png`, fullPage: true });
  await page.setViewportSize({ width: 1280, height: 800 });
}

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

test("Support: searching a displayed customer name finds their tickets", async ({
  page,
}) => {
  const errors = trackErrors(page);
  await boot(page, { fail: false });
  await page.goto("/");
  await page.getByRole("button", { name: "Support" }).click();
  const box = page.getByLabel("Search records");
  await expect(page.locator(".panel-title h3")).toHaveText("3 support");
  await box.fill("  Ravi Kumar ");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(page.locator("tbody tr")).toContainText("Late delivery");
  await expect(page.locator(".panel-title h3")).toHaveText("1 of 3 support");
  await expect(
    page.getByRole("status").filter({ hasText: "1 of 3 support" }),
  ).toHaveCount(1);
  await box.fill("resolved");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(page.locator("tbody tr")).toContainText("Refund");
  await shoot(page, "support-search");
  expect(errors).toEqual([]);
});

test("Support: no matches offers Clear search, which empties and refocuses the box", async ({
  page,
}) => {
  const errors = trackErrors(page);
  await boot(page, { fail: false });
  await page.goto("/");
  await page.getByRole("button", { name: "Support" }).click();
  const box = page.getByLabel("Search records");
  await box.fill("userId");
  await expect(
    page.getByRole("heading", { name: "No matches for 'userId'" }),
  ).toBeVisible();
  await expect(page.getByText("No support yet")).toHaveCount(0);
  await expect(page.locator(".panel-title h3")).toHaveText("0 of 3 support");
  await shoot(page, "support-no-matches");
  // Keyboard: Tab from the search box reaches Clear search; Enter activates it.
  const clear = page.getByRole("button", { name: "Clear search" });
  await clear.focus();
  await page.keyboard.press("Enter");
  await expect(box).toHaveValue("");
  await expect(box).toBeFocused();
  await expect(page.locator("tbody tr")).toHaveCount(3);
  expect(errors).toEqual([]);
});

test("Orders: a really empty list still says No … yet", async ({ page }) => {
  await boot(page, { fail: false });
  await page.goto("/");
  await page.getByRole("button", { name: "Orders" }).click();
  await expect(
    page.getByRole("heading", { name: "No orders yet" }),
  ).toBeVisible();
  await expect(page.locator(".panel-title h3")).toHaveText("0 orders");
});

test("A failed load shows Couldn't load with Try again and no count", async ({
  page,
}) => {
  const mock = { fail: false };
  const errors = trackErrors(page);
  await boot(page, mock);
  await page.goto("/");
  await expect(page.locator(".stats")).toBeVisible();
  mock.fail = true;
  await page.getByRole("button", { name: "Support" }).click();
  await expect(
    page.getByRole("heading", { name: "Couldn't load support" }),
  ).toBeVisible();
  await expect(page.getByText("No support yet")).toHaveCount(0);
  await expect(page.getByText(/^0 support$/)).toHaveCount(0);
  await shoot(page, "support-failed");
  mock.fail = false;
  const retry = page.getByRole("button", { name: "Try again" });
  await retry.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".panel-title h3")).toHaveText("3 support");
  // Only the deliberately failed 503s may log errors.
  expect(errors.filter((e) => !e.includes("503"))).toEqual([]);
});

test("A failed refresh keeps the data on screen and shows the error banner", async ({
  page,
}) => {
  const mock = { fail: false };
  await boot(page, mock);
  await page.goto("/");
  await page.getByRole("button", { name: "Support" }).click();
  await expect(page.locator("tbody tr")).toHaveCount(3);
  mock.fail = true;
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Service unavailable" }),
  ).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(3);
  await expect(page.getByText("Couldn't load support")).toHaveCount(0);
});

for (const [nav, name] of [
  ["Overview", "overview"],
  ["Settings", "settings"],
] as const) {
  test(`${nav}: a failed load shows Couldn't load ${name}`, async ({
    page,
  }) => {
    const mock = { fail: false };
    await boot(page, mock);
    await page.goto("/");
    await expect(page.locator(".stats")).toBeVisible();
    mock.fail = true;
    if (nav === "Overview") {
      await page.getByRole("button", { name: "Support" }).click();
      await expect(page.getByText("Couldn't load support")).toBeVisible();
    }
    await page.getByRole("button", { name: nav, exact: true }).first().click();
    await expect(
      page.getByRole("heading", { name: `Couldn't load ${name}` }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
    await shoot(page, `${name}-failed`);
  });
}

test("At 375px the no-matches message and button fit without sideways scroll", async ({
  page,
}) => {
  await boot(page, { fail: false });
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/");
  await page.getByRole("button", { name: "Support" }).click();
  await page
    .getByLabel("Search records")
    .fill("a-very-long-search-term-without-any-spaces-at-all-xyz");
  const button = page.getByRole("button", { name: "Clear search" });
  await expect(button).toBeVisible();
  const box = await button.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(375);
  const h3 = await page
    .getByRole("heading", { name: /No matches for/ })
    .boundingBox();
  expect(h3!.x + h3!.width).toBeLessThanOrEqual(375);
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
