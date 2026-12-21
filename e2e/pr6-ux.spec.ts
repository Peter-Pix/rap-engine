import { expect, test } from "./fixtures";

/**
 * PR6 — UX poctivost: kredity na profilu, produkce u tracklistu,
 * roční kotvy na ose, honest homepage karta, prázdný kalendář.
 */
test.describe("PR6 — síť, kredity a osa", () => {
  test("profil DJ Wiche má Kredity a ego-síť přiznává výběr", async ({ page }) => {
    await page.goto("/raperi/dj-wich");
    const main = page.locator("main").first();
    await expect(main.getByRole("heading", { name: "Kredity" })).toBeVisible();
    const text = await main.innerText();
    expect(text).toMatch(/Produkoval:\s*301/);
    expect(text).toMatch(/Nahrál:\s*440/);
    expect(text).toMatch(/Ukázka 8 z \d+ přímých vazeb/);
  });

  test("album ukazuje doloženou produkci u tracklistu", async ({ page }) => {
    await page.goto("/alba/done");
    const main = page.locator("main").first();
    const text = await main.innerText();
    expect(text).toMatch(/Doložená produkce:/);
    expect(text).toMatch(/z 15\s*pozic/);

    // Discogs-only tracklist (bez Deezer URL) se musí počítat podle názvů
    await page.goto("/alba/mc-ktory-vedel-privela");
    await expect(page.locator("main").first()).toContainText(/10 z 10\s*pozic/);
  });

  test("časová osa má roční kotvy", async ({ page }) => {
    await page.goto("/casova-osa");
    await expect(page.locator('a[href="#rok-2025"]').first()).toBeVisible();
    await expect(page.locator("section#rok-2025")).toBeVisible();
  });

  test("homepage karta o novinkách nelže o okamžitém přidání", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Nové desky hlídáme dvakrát týdně")).toBeVisible();
    await expect(page.getByText(/hned ho přidáme/)).toHaveCount(0);
  });

  test("prázdný kalendář se přizná", async ({ page }) => {
    await page.goto("/akce");
    await expect(page.getByText(/Kalendář je zatím prázdný/)).toBeVisible();
  });
});
