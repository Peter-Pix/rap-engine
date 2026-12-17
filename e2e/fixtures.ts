import { test as base } from "@playwright/test";
import type { TestInfo } from "@playwright/test";

/** Každý test = izolovaný návštěvník. Prevence sdíleného 429 mezi testy. */
function testIp(testInfo: TestInfo): string {
  let hash = 0;
  for (const char of testInfo.testId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `10.${(testInfo.workerIndex % 200) + 1}.${(hash >>> 8) & 255}.${hash & 255}`;
}

export const test = base.extend({
  page: async ({ page }, run, testInfo) => {
    await page.setExtraHTTPHeaders({ "x-forwarded-for": testIp(testInfo) });
    await run(page);
  },
  request: async ({ playwright, baseURL }, run, testInfo) => {
    const request = await playwright.request.newContext({
      baseURL,
      extraHTTPHeaders: { "x-forwarded-for": testIp(testInfo) },
    });
    await run(request);
    await request.dispose();
  },
});

export { expect } from "@playwright/test";
export type { Page, Locator } from "@playwright/test";
