import { expect, test } from "./fixtures";

test.describe("Formuláře — bez produkčního odeslání", () => {
  test("prázdná přihláška se neodešle a prozradí povinná pole", async ({ page }) => {
    let posts = 0;
    await page.route("**/api/artist-application", async (route) => {
      posts++;
      await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    });
    await page.goto("/");
    await page.getByText("Znáš rappera, co tu chybí?").click();
    await expect(page.locator('input[type="email"]')).toBeVisible();
    await page.getByRole("button", { name: "Odeslat", exact: true }).click();
    expect(posts).toBe(0);
    expect(await page.locator("form :invalid").count()).toBeGreaterThan(0);
  });

  test("dvojí submit v téže event smyčce vytvoří jen jeden request", async ({ page }) => {
    let posts = 0;
    await page.route("**/api/artist-application", async (route) => {
      posts++;
      await new Promise((resolve) => setTimeout(resolve, 100));
      await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    });
    await page.goto("/");
    await page.getByText("Znáš rappera, co tu chybí?").click();
    const form = page.locator("form").filter({ has: page.getByRole("button", { name: "Odeslat", exact: true }) });
    await form.getByPlaceholder("např. Karel").fill("Testovací interpret");
    await form.getByPlaceholder("např. Praha").fill("Praha");
    await form.locator('input[type="email"]').fill("test@example.invalid");

    await form.evaluate((element) => {
      const htmlForm = element as HTMLFormElement;
      htmlForm.requestSubmit();
      htmlForm.requestSubmit();
    });

    await expect(page.getByText(/Přihláška je na cestě/)).toBeVisible();
    expect(posts, "dvojí submit nesmí odeslat dvě přihlášky").toBe(1);
  });
});

test.describe("Navigace — desktop Objevuj", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1024, "desktop only");

  test("po navigaci se mega-menu zavře", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Objevuj" }).click();
    const link = page.getByRole("link", { name: "Producenti", exact: true });
    await expect(link).toBeVisible();
    await link.click();
    await expect(page).toHaveURL(/\/producenti$/);
    await expect(link).toBeHidden();
  });
});

test.describe("Navigace — mobilní drawer", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) >= 768, "mobile only");

  test("po kliknutí na odkaz se drawer zavře", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Otevřít menu" }).click();
    const nav = page.getByRole("navigation", { name: "Hlavní menu" });
    await expect(nav).toBeVisible();
    await nav.getByRole("link", { name: "Producenti" }).click();
    await expect(page).toHaveURL(/\/producenti$/);
    await expect(nav).toBeHidden();
  });

  test("menu jde scrollovat na konec a poslední položky jsou klikatelné", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Otevřít menu" }).click();
    const nav = page.getByRole("navigation", { name: "Hlavní menu" });
    await expect(nav).toBeVisible();

    const scroller = nav.getByTestId("mobile-menu-scroll");
    const dims = await scroller.evaluate((el) => ({
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
    }));
    expect(dims.scrollHeight, "menu nemá co scrollovat — poslední položky musí být pod foldem").toBeGreaterThan(
      dims.clientHeight,
    );

    // Cesta a Porovnání jsou na konci menu
    const names = (await nav.getByRole("link").allTextContents()).map((s) => s.replace(/\s+/g, " ").trim());
    expect(names.slice(-2)).toEqual(["Cesta mezi rappery", "Porovnat rappery"]);

    // scroll na konec a klik na Zeptej se databáze
    await scroller.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    const ask = nav.getByRole("link", { name: "Zeptej se databáze" });
    await expect(ask).toBeVisible();
    await ask.click();
    await expect(page).toHaveURL(/\/zeptej-se/);

    // zpět a klik na Cesta mezi rappery
    await page.goto("/");
    await page.getByRole("button", { name: "Otevřít menu" }).click();
    const nav2 = page.getByRole("navigation", { name: "Hlavní menu" });
    const scroller2 = nav2.getByTestId("mobile-menu-scroll");
    await scroller2.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    const cesta = nav2.getByRole("link", { name: "Cesta mezi rappery" });
    await expect(cesta).toBeVisible();
    await cesta.click();
    await expect(page).toHaveURL(/\/cesta/);
  });
});
