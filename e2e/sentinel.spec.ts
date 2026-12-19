import { expect, test } from "./fixtures";

/**
 * Sentinel UI — běží jen lokálně s env (E2E_SENTINEL=1): vyžaduje
 * SENTINEL_DATABASE_URL + SENTINEL_ADMIN_TOKEN v .env.local. V CI je skip —
 * privátní DB nemá být dosažitelná z GitHub runnerů.
 */
test.skip(!process.env.E2E_SENTINEL, "vyžaduje privátní Sentinel env");

test.describe("Sentinel — Data Integrity Center", () => {
  test("dashboard bez přihlášení přesměruje na login", async ({ page }) => {
    await page.goto("/sentinel");
    await expect(page).toHaveURL(/\/sentinel\/login$/);
    await expect(page.getByText("4RAP Sentinel")).toBeVisible();
  });

  test("špatný token se nepřihlásí", async ({ page }) => {
    await page.goto("/sentinel/login");
    await page.getByPlaceholder("Operátorský token").fill("spatny-token");
    await page.getByRole("button", { name: "Vstoupit" }).click();
    await expect(page.getByText("Neplatný token")).toBeVisible();
  });

  test("správný token otevře dashboard s fakty", async ({ page }) => {
    const token = process.env.SENTINEL_ADMIN_TOKEN;
    expect(token).toBeTruthy();
    await page.goto("/sentinel/login");
    await page.getByPlaceholder("Operátorský token").fill(token!);
    await page.getByRole("button", { name: "Vstoupit" }).click();
    await expect(page.getByText("Data Integrity Center")).toBeVisible();
    await expect(page.getByText("fact_album_sativa.track_count.v1")).toBeVisible();
  });
});
