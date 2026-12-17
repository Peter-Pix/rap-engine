import { expect, test } from "./fixtures";

test.describe("Producenti — role odvozené z kreditů", () => {
  test("DJ Wich je v katalogu přesně jednou a odkazuje na svůj existující profil", async ({ page }) => {
    await page.goto("/producenti");
    await page.getByPlaceholder("Hledat...").fill("Wich");
    const links = page.locator('a[href="/raperi/dj-wich"]');
    await expect(links).toBeVisible();
    await expect(links).toHaveCount(1);
    await expect(page.getByText("1 výsledek", { exact: true })).toBeVisible();
    await expect(page.getByText("Žádné výsledky")).toHaveCount(0);

    await links.click();
    await expect(page).toHaveURL(/\/raperi\/dj-wich$/);
    await expect(page.locator("h1")).toContainText("DJ Wich");
  });

  for (const fixture of [
    { query: "Decky", href: "/raperi/decky" },
    { query: "Dj Fatte", href: "/raperi/dj-fatte" },
    { query: "Mike Trafik", href: "/raperi/mike-trafik" },
  ]) {
    test(`${fixture.query} se objeví podle PRODUCED_BY kreditů`, async ({ page }) => {
      await page.goto("/producenti");
      await page.getByPlaceholder("Hledat...").fill(fixture.query);
      await expect(page.locator(`a[href="${fixture.href}"]`)).toBeVisible();
    });
  }

  test("původní producenti zůstávají v katalogu", async ({ page }) => {
    await page.goto("/producenti");
    await expect(page.locator('a[href^="/producenti/"]').first()).toBeVisible();
  });

  test("Ektor × DJ Wich ukáže Tetris s oddělenými rolemi interpret/producent", async ({ page }) => {
    await page.goto("/porovnat?a=artist_ektor&b=artist_dj-wich");
    await expect(page.getByRole("heading", { name: "Společné projekty" })).toBeVisible();
    const project = page.locator('a[href="/alba/tetris"]');
    await expect(project).toBeVisible();
    await expect(project).toContainText("Tetris");
    await expect(project).toContainText(/Ektor · interpret/);
    await expect(project).toContainText(/DJ Wich · interpret i producent/);
  });
});
