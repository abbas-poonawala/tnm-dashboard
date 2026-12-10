import { test, expect } from "@playwright/test";
import { mockAppApis } from "./fixtures";
import {
  expectContainedWithinViewport,
  ignoreBrowserErrors,
  expectNoBrowserErrors,
  expectNoPageOverflow,
  prepareApp,
} from "./helpers";

const routes = [
  "/",
  "/transactions",
  "/categories",
  "/products",
  "/colour-of-the-week",
  "/basket",
  "/inventory",
  "/restocking",
  "/suppliers",
  "/customers",
  "/profitability",
  "/day",
  "/trends",
];
const widths = [320, 390, 768, 1024, 1440];

test.beforeEach(async ({ page }) => {
  await prepareApp(page);
});

test.afterEach(async ({ page }) => {
  expectNoBrowserErrors(page);
});

test.describe("responsive routes", () => {
  for (const width of widths) {
    for (const route of routes) {
      test(`${route} fits at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await mockAppApis(page);
        await page.goto(route, { waitUntil: "networkidle" });
        await page.locator(".dashboard-content").waitFor({ state: "visible" });
        await expectNoPageOverflow(page);
      });
    }
  }

  for (const width of [320, 390, 768]) {
    for (const route of routes) {
      test(`${route} tabs fit at ${width}px`, async ({ page }) => {
        test.setTimeout(120_000);
        await page.setViewportSize({ width, height: 900 });
        await mockAppApis(page);
        await page.goto(route, { waitUntil: "networkidle" });
        const tabs = page.getByRole("tab");
        const count = await tabs.count();
        for (let index = 0; index < count; index += 1) {
          const tab = tabs.nth(index);
          await tab.click();
          await expect(tab).toHaveAttribute("aria-selected", "true");
          await page.waitForLoadState("networkidle");
          await expectNoPageOverflow(page);
        }
      });
    }
  }
});

test.describe("contained content", () => {
  for (const width of widths) {
    test(`Overview target values fit at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await mockAppApis(page);
      await page.goto("/", { waitUntil: "networkidle" });
      const cards = page.locator(".target-progress-card");
      await expect(cards).toHaveCount(3);
      await expect(cards.first().locator(".MuiTypography-root")).toContainText("1,20,242.5");
      await expect(cards.nth(2).locator(".MuiTypography-root")).toContainText("Unavailable");
      await expectContainedWithinViewport(page, ".target-progress-card");
      await expectNoPageOverflow(page);
    });

    test(`Restock log warnings and table fit at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await mockAppApis(page, {
        "/api/analytics/restocking/log": {
          status: "ok",
          sheet_name: "Restock Log",
          available: true,
          write_enabled: false,
          total: 1,
          summary: { pending: 1, restocked: 0, duplicates: 0, invalid_rows: 0 },
          records: [{
            row_number: 2,
            key: "long-item",
            item: `Unavailable_${"x".repeat(240)}`,
            shade: "Shade",
            barcode: "1234567890123",
            restock_from: "Bhiwandi",
            date: "2026-12-07",
            time: "10:30",
            notes: "A long note that must stay inside the table's horizontal scroller.",
            current_quantity: 1,
            restocked: false,
            restocked_raw: "No",
            duplicate: false,
          }],
          warnings: [`Unavailable_${"x".repeat(240)}`],
        },
      });
      await page.goto("/restocking", { waitUntil: "networkidle" });
      await page.getByRole("tab", { name: "Restock log" }).click();
      await page.getByRole("heading", { name: "Restock log" }).waitFor();
      await expectContainedWithinViewport(page, ".data-warning");
      await expectNoPageOverflow(page);
      const table = page.locator(".data-table-scroll");
      const dimensions = await table.evaluate((element) => ({
        clientWidth: element.clientWidth,
        scrollWidth: element.scrollWidth,
      }));
      expect(dimensions.scrollWidth).toBeGreaterThan(dimensions.clientWidth);
    });
  }

  test("Restock log errors fit at 320px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 900 });
    await mockAppApis(page);
    ignoreBrowserErrors(page, /status of 500/);
    await page.route("**/api/analytics/restocking/log", async (route) => {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ detail: `Unavailable_${"x".repeat(240)}` }),
      });
    });
    await page.goto("/restocking", { waitUntil: "networkidle" });
    await page.getByRole("tab", { name: "Restock log" }).click();
    await page.getByRole("heading", { name: "Restock log" }).waitFor();
    await expectContainedWithinViewport(page, ".data-error");
    await expectNoPageOverflow(page);
  });
});
