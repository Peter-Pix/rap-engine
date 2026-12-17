import { expect, test, type Page } from "./fixtures";

const PEOPLE: Record<string, { title: string; slug: string }> = {
  artist_yzomandias: { title: "Yzomandias", slug: "yzomandias" },
  artist_ektor: { title: "Ektor", slug: "ektor" },
  "artist_dj-wich": { title: "DJ Wich", slug: "dj-wich" },
};

function pathPayload(from: string, to: string) {
  const a = PEOPLE[from] ?? { title: from, slug: from.replace(/^artist_/, "") };
  const b = PEOPLE[to] ?? { title: to, slug: to.replace(/^artist_/, "") };
  return {
    found: true,
    distance: 1,
    explored: 2,
    steps: [
      { id: from, type: "artist", slug: a.slug, title: a.title, relationLabel: "", relation: "START" },
      { id: to, type: "artist", slug: b.slug, title: b.title, relationLabel: "spolupráce", relation: "RELATED_ARTIST" },
    ],
  };
}

async function mockPaths(page: Page, delayFor: (pair: string) => number = () => 0) {
  const pairs: string[] = [];
  await page.route("**/api/cesta?**", async (route) => {
    const url = new URL(route.request().url());
    const from = url.searchParams.get("from")!;
    const to = url.searchParams.get("to")!;
    const pair = `${from}→${to}`;
    pairs.push(pair);
    await new Promise((resolve) => setTimeout(resolve, delayFor(pair)));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(pathPayload(from, to)),
    });
  });
  return pairs;
}

async function pickEmptyArtist(page: Page, title: string) {
  await page.getByPlaceholder("Hledej rappera…").first().fill(title);
  await page.getByRole("button", { name: title, exact: true }).click();
}

async function replaceTarget(page: Page, title: string) {
  await page.getByRole("button", { name: "Změnit" }).last().click();
  await pickEmptyArtist(page, title);
}

const resultHeading = (page: Page) => page.getByRole("heading", { level: 2 });

test.describe("Cesta — identita výsledku a sdílení", () => {
  test("změna cíle okamžitě skryje starý výsledek i sdílení", async ({ page }) => {
    await mockPaths(page);
    await page.goto("/cesta?from=artist_yzomandias&to=artist_ektor");
    await expect(resultHeading(page)).toContainText("Yzomandias");
    await expect(resultHeading(page)).toContainText("Ektor");
    await expect(page.getByRole("button", { name: "Sdílet cestu" })).toBeVisible();

    await replaceTarget(page, "DJ Wich");

    await expect(resultHeading(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Sdílet cestu" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Najdi cestu" })).toBeEnabled();
  });

  test("pozdní stará odpověď nepřepíše novější dvojici ani URL", async ({ page }) => {
    const oldPair = "artist_yzomandias→artist_ektor";
    const pairs = await mockPaths(page, (pair) => pair === oldPair ? 450 : 20);
    await page.goto("/cesta?from=artist_yzomandias&to=artist_ektor");
    await expect.poll(() => pairs.length).toBeGreaterThan(0);

    await replaceTarget(page, "DJ Wich");
    await page.getByRole("button", { name: "Najdi cestu" }).click();

    await expect(resultHeading(page)).toContainText("DJ Wich");
    await expect(page).toHaveURL(/to=artist_dj-wich/);
    await page.waitForTimeout(650);
    await expect(resultHeading(page)).toContainText("DJ Wich");
    await expect(resultHeading(page)).not.toContainText("Ektor");
    await expect(page).toHaveURL(/to=artist_dj-wich/);
  });

  test("změna vstupu během requestu zneplatní odpověď ještě před novým hledáním", async ({ page }) => {
    const pairs = await mockPaths(page, () => 350);
    await page.goto("/cesta");
    await pickEmptyArtist(page, "Yzomandias");
    await pickEmptyArtist(page, "Ektor");
    await page.getByRole("button", { name: "Najdi cestu" }).click();
    await expect.poll(() => pairs.length).toBe(1);

    await replaceTarget(page, "DJ Wich");
    await page.waitForTimeout(500);

    await expect(resultHeading(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/cesta$/);
    await expect(page.getByRole("button", { name: "Najdi cestu" })).toBeEnabled();
  });

  test("sdílený odkaz obsahuje spočítanou dvojici a reload jej znovu vykreslí", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await mockPaths(page);
    const url = "/cesta?from=artist_yzomandias&to=artist_ektor";
    await page.goto(url);
    await expect(resultHeading(page)).toContainText("Ektor");

    await page.getByRole("button", { name: "Sdílet cestu" }).click();
    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboard).toContain("from=artist_yzomandias");
    expect(clipboard).toContain("to=artist_ektor");

    await page.reload();
    await expect(resultHeading(page)).toContainText("Yzomandias");
    await expect(resultHeading(page)).toContainText("Ektor");
  });

  test("denní výzva vykreslí výsledek pro dvojici, kterou právě nastavila", async ({ page }) => {
    await mockPaths(page);
    await page.goto("/cesta");
    await page.getByRole("button", { name: "Přijmout výzvu" }).click();
    await expect(resultHeading(page)).toBeVisible();
    await expect(page).toHaveURL(/[?&]from=artist_/);
    await expect(page).toHaveURL(/[?&]to=artist_/);
  });

  test("skutečné API: Ektor × DJ Wich má doloženou cestu", async ({ page }) => {
    test.setTimeout(45_000);
    await page.goto("/cesta?from=artist_ektor&to=artist_dj-wich");
    await expect(resultHeading(page)).toContainText("Ektor");
    await expect(resultHeading(page)).toContainText("DJ Wich");
    await expect(page.locator("ol a[href^='/']").first()).toBeVisible();
  });

  test("neznámé ID ukáže kontrolovaný stav, ne spadlou stránku", async ({ page }) => {
    await page.goto("/cesta?from=artist_neexistuje&to=artist_taky-neexistuje");
    await expect(page.getByText("Žádná cesta")).toBeVisible();
    await expect(page.locator("h1")).toContainText("Cesta mezi rappery");
  });
});
