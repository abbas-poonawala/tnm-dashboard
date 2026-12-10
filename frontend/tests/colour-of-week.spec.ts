import { test, expect } from "@playwright/test";
import { mockAppApis } from "./fixtures";
import {
  expectContainedWithinViewport,
  expectNoBrowserErrors,
  expectNoPageOverflow,
  ignoreBrowserErrors,
  prepareApp,
} from "./helpers";

const emptyResult = {
  status: "ok",
  reason: "Colour of the Week",
  date_range: { start_date: "2026-11-08", end_date: "2026-12-07" },
  summary: {
    line_count: 0,
    bill_count: 0,
    variant_count: 0,
    units_sold: "0",
    matched_product_revenue: "0",
    recorded_item_profit: "0",
    recorded_margin_percent: null,
    revenue_share_percent: null,
    average_revenue_per_bill: null,
  },
  colours: [],
  data_quality: {
    unmatched_catalog_item_rows: 0,
    invalid_product_total_rows: 0,
    invalid_recorded_profit_rows: 0,
    invalid_quantity_rows: 0,
  },
};

test.beforeEach(async ({ page }) => {
  await prepareApp(page);
});

test.afterEach(async ({ page }) => {
  expectNoBrowserErrors(page);
});

test("shows tagged Colour of the Week performance", async ({ page }) => {
  await mockAppApis(page);
  await page.goto("/colour-of-the-week", { waitUntil: "networkidle" });

  await expect(page.getByRole("heading", { name: "Colour of the Week", exact: true, level: 2 })).toBeVisible();
  await expect(page.locator(".topbar-heading h1")).toHaveText("Colour of the Week");
  await expect(page.getByText("Includes BillItems where Reason of Change is “Colour of the Week”.", { exact: false })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cotton Comfy 4" })).toBeVisible();
  await expect(page.locator(".metric-card").filter({ hasText: /^Tagged revenue/ })).toContainText("₹260");
  await expect(page.locator(".metric-card").filter({ hasText: /^Units sold/ })).toContainText("3");
  await expect(page.getByRole("cell", { name: "Cotton Comfy 4" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "19.23%" })).toBeVisible();
});

test("explains when no tagged sales exist", async ({ page }) => {
  await mockAppApis(page, {
    "/api/analytics/colour-of-the-week": emptyResult,
  });
  await page.goto("/colour-of-the-week", { waitUntil: "networkidle" });

  await expect(page.getByText("No Colour of the Week sales are tagged in this date range.")).toBeVisible();
  await expect(page.locator(".data-table")).toHaveCount(0);
  await expect(page.locator(".colour-week-highlight")).toHaveCount(0);
});

test("contains long colour names and large values at 320px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await mockAppApis(page, {
    "/api/analytics/colour-of-the-week": {
      ...emptyResult,
      summary: {
        ...emptyResult.summary,
        line_count: 1,
        bill_count: 1,
        variant_count: 1,
        units_sold: "123456789",
        matched_product_revenue: "12345678901234567890.12",
        recorded_item_profit: "12345678901234567890.12",
        recorded_margin_percent: "100",
        revenue_share_percent: "100",
        average_revenue_per_bill: "12345678901234567890.12",
      },
      colours: [{
        category: "Unassigned",
        sub_category: null,
        item: `Unavailable_${"x".repeat(240)}`,
        shade: `Shade_${"y".repeat(240)}`,
        matched_product_revenue: "12345678901234567890.12",
        recorded_item_profit: "12345678901234567890.12",
        recorded_margin_percent: "100",
        quantity_sold: "123456789",
        bill_count: 1,
        line_count: 1,
      }],
    },
  });
  await page.goto("/colour-of-the-week", { waitUntil: "networkidle" });

  await expectContainedWithinViewport(page, ".colour-week-highlight");
  await expectContainedWithinViewport(page, ".metric-card");
  await expectNoPageOverflow(page);
});

test("shows a contained API error", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await mockAppApis(page);
  ignoreBrowserErrors(page, /status of 500/);
  await page.route((url) => url.pathname === "/api/analytics/colour-of-the-week", async (route) => {
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ detail: `Unavailable_${"x".repeat(240)}` }),
    });
  });
  await page.goto("/colour-of-the-week", { waitUntil: "networkidle" });

  await expect(page.getByRole("alert")).toContainText("Could not load Colour of the Week sales.");
  await expectContainedWithinViewport(page, ".data-error");
  await expectNoPageOverflow(page);
});
