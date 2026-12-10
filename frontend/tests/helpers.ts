import { expect, type Page } from "@playwright/test";

const browserErrors = new WeakMap<Page, { messages: string[]; ignored: RegExp[] }>();

export async function prepareApp(page: Page) {
  await page.addInitScript(() => {
    sessionStorage.setItem("tnm_basic_auth", "Basic dGVzdDp0ZXN0");
    localStorage.setItem("tnm-dashboard:appearance", "light");
  });
  const errors = { messages: [] as string[], ignored: [] as RegExp[] };
  browserErrors.set(page, errors);
  page.on("pageerror", (error) => errors.messages.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.messages.push(message.text());
  });
}

export function ignoreBrowserErrors(page: Page, pattern: RegExp) {
  browserErrors.get(page)?.ignored.push(pattern);
}

export function expectNoBrowserErrors(page: Page) {
  const errors = browserErrors.get(page) ?? { messages: [], ignored: [] };
  expect(errors.messages.filter((message) => !errors.ignored.some((pattern) => pattern.test(message)))).toEqual([]);
}

export async function expectContainedWithinViewport(page: Page, selector: string) {
  const boxes = await page.locator(selector).evaluateAll((elements) =>
    elements.map((element) => {
      const rect = element.getBoundingClientRect();
      return {
        left: rect.left,
        right: rect.right,
        clientWidth: element.clientWidth,
        scrollWidth: element.scrollWidth,
      };
    }),
  );
  expect(boxes.length).toBeGreaterThan(0);
  for (const box of boxes) {
    expect(box.left).toBeGreaterThanOrEqual(-1);
    expect(box.right).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
    expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth + 1);
  }
}

export async function expectNoPageOverflow(page: Page) {
  const result = await page.evaluate(() => {
    const viewportWidth = window.innerWidth;
    const offenders: string[] = [];
    for (const element of document.querySelectorAll("body *")) {
      const rect = element.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      if (rect.right <= viewportWidth + 1 && rect.left >= -1) continue;
      let ancestor = element.parentElement;
      let clipped = false;
      while (ancestor) {
        const style = getComputedStyle(ancestor);
        if (["auto", "scroll", "hidden"].includes(style.overflowX)) {
          clipped = true;
          break;
        }
        ancestor = ancestor.parentElement;
      }
      if (!clipped) {
        offenders.push(
          `${element.tagName.toLowerCase()}.${String(element.className).slice(0, 80)} ` +
          `[${Math.round(rect.left)}..${Math.round(rect.right)}] ` +
          `parent=${String(element.parentElement?.className).slice(0, 100)}`,
        );
      }
      if (offenders.length >= 12) break;
    }
    return {
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      offenders,
    };
  });
  expect(result.offenders).toEqual([]);
  expect(result.scrollWidth).toBeLessThanOrEqual(result.clientWidth + 1);
}
