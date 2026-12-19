import { expect, test } from "./fixtures";

/** Playwright worker nemusí mít cwd v repu — zkoušíme vícero cest k .env.local. */
function localEnv(key: string): string | undefined {
  const { readFileSync } = require("node:fs");
  const path = require("node:path");
  const candidates = [path.join(__dirname, "..", ".env.local"), path.join(process.cwd(), ".env.local"), ".env.local"];
  for (const file of candidates) {
    try {
      for (const line of readFileSync(file, "utf8").split("\n")) {
        const [k, ...rest] = line.split("=");
        if (k === key) {
          const value = rest.join("=").trim().replace(/^"|"$/g, "");
          if (value) return value;
        }
      }
    } catch {}
  }
  return undefined;
}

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
    // Pozor: v workeru může být proměnná nastavená na prázdný řetězec,
    // proto `||` a ne `??`.
    const token = process.env.SENTINEL_ADMIN_TOKEN || localEnv("SENTINEL_ADMIN_TOKEN");
    expect(token).toBeTruthy();
    await page.goto("/sentinel/login");
    await page.getByPlaceholder("Operátorský token").fill(token!);
    await page.getByRole("button", { name: "Vstoupit" }).click();
    await expect(page.getByText("Data Integrity Center")).toBeVisible();
    await expect(page.getByText("fact_album_sativa.track_count.v1")).toBeVisible();
  });
});
