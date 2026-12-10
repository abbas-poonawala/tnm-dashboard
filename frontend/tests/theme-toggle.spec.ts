import { test, expect } from "@playwright/test";
import { mockAppApis } from "./fixtures";
import { expectNoBrowserErrors, prepareApp } from "./helpers";

test.beforeEach(async ({ page }) => {
  await prepareApp(page);
  await mockAppApis(page);
});

test.afterEach(async ({ page }) => {
  expectNoBrowserErrors(page);
});

test("Skiper bulb follows the persisted appearance", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const trigger = page.getByRole("button", { name: /Appearance:/ });
  const icon = trigger.locator(".mode-toggle-icon");

  await expect(trigger).toHaveAttribute("aria-label", "Appearance: Light. Change appearance");
  await expect(icon).toHaveAttribute("data-theme", "light");

  await trigger.click();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(trigger).toHaveAttribute("aria-label", "Appearance: Dark. Change appearance");
  await expect(icon).toHaveAttribute("data-theme", "dark");
  expect(await page.evaluate(() => localStorage.getItem("tnm-dashboard:appearance"))).toBe("dark");

  await trigger.click();
  await page.getByRole("menuitemradio", { name: "System" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "system");
  await expect(trigger).toHaveAttribute("aria-label", "Appearance: System. Change appearance");
  expect(await page.evaluate(() => localStorage.getItem("tnm-dashboard:appearance"))).toBeNull();
});

test("appearance menu keeps keyboard navigation and focus return", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const trigger = page.getByRole("button", { name: /Appearance:/ });

  await trigger.focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitemradio", { name: "Light" })).toBeFocused();
  await page.keyboard.press("End");
  await expect(page.getByRole("menuitemradio", { name: "Dark" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(trigger).toBeFocused();

  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("bulb animation respects reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/", { waitUntil: "networkidle" });
  const durations = await page.locator(".mode-toggle-filament, .mode-toggle-rays").evaluateAll(
    (elements) => elements.map((element) => getComputedStyle(element).transitionDuration),
  );
  expect(durations).toEqual(["0s", "0s"]);
});
