import { expect, test } from "./fixtures";

test.describe("Ověřené datové regrese z auditu", () => {
  test("Strapovo EP má Strapa i ve vazbách a zmizelo z Ektorovy diskografie", async ({ page }) => {
    await page.goto("/alba/mc-ktory-vedel-privela");
    await expect(page.locator("h1").first()).toContainText("MC, ktorý vedel priveľa");
    await expect(page.locator('a[href="/raperi/strapo"]').first()).toBeVisible();

    await page.goto("/raperi/ektor");
    await expect(page.locator('a[href="/alba/mc-ktory-vedel-privela"]')).toHaveCount(0);
  });

  test("Sativa používá ověřených 12 skladeb a 34 minut", async ({ page }) => {
    await page.goto("/alba/sativa");
    const text = await page.locator("main").first().innerText();
    expect(text).toMatch(/Počet skladeb:\s*12/i);
    expect(text).toMatch(/Délka:\s*34 min/i);
  });

  test("Tetris uvádí oba autory, 16 skladeb a 52 minut", async ({ page }) => {
    await page.goto("/alba/tetris");
    const main = page.locator("main").first();
    await expect(main.locator('a[href="/raperi/ektor"]').first()).toBeVisible();
    await expect(main.locator('a[href="/raperi/dj-wich"]').first()).toBeVisible();
    const text = await main.innerText();
    expect(text).toContain("16 skladeb");
    expect(text).toMatch(/52 minut|52 min/i);
  });
});
