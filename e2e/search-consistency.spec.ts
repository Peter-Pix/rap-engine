import { expect, test, type Page } from "./fixtures";

async function fillSearch(page: Page, placeholder: string, query: string) {
  const input = page.getByPlaceholder(placeholder);
  await input.fill(query);
}

test.describe("Hledání — diakritika a relevance", () => {
  for (const query of ["reznik", "Řezník", "  ŘEZNÍK  "]) {
    test(`/raperi najde Řezníka pro „${query}“`, async ({ page }) => {
      await page.goto("/raperi");
      await fillSearch(page, "Hledat interpreta…", query);
      const result = page.locator('a[href="/raperi/reznik"]');
      await expect(result).toBeVisible();
      await expect(page.getByText(/0 z 0|0 interpretů/)).toHaveCount(0);
    });
  }

  test("/skladby vrátí stejnou množinu pro reznik i Řezník", async ({ page }) => {
    const readCount = async (query: string) => {
      await page.goto("/skladby");
      const responsePromise = page.waitForResponse((response) =>
        response.url().includes("/api/listing") && response.url().includes("type=track"),
      );
      await fillSearch(page, "Hledat...", query);
      const response = await responsePromise;
      expect(response.ok()).toBeTruthy();
      const data = await response.json() as { total: number };
      const status = page.locator("p").filter({ hasText: /^\d+ výsled/ }).first();
      await expect(status).toBeVisible({ timeout: 15_000 });
      await expect.poll(async () => Number((await status.textContent())?.match(/^\d+/)?.[0])).toBe(data.total);
      return data.total;
    };
    const plain = await readCount("reznik");
    const accented = await readCount("řezník");
    expect(plain).toBeGreaterThan(0);
    expect(accented).toBe(plain);
  });

  test("žánr Grime je při přesném dotazu první", async ({ page }) => {
    await page.goto("/zanry");
    await fillSearch(page, "Hledat...", "Grime");
    const first = page.locator('a[href^="/zanry/"]').first();
    await expect(first).toHaveAttribute("href", "/zanry/grime");
  });

  test("label Milion+ je při přesném dotazu první", async ({ page }) => {
    await page.goto("/labely");
    await fillSearch(page, "Hledat...", "Milion+");
    const first = page.locator('a[href^="/labely/"]').first();
    await expect(first).toHaveAttribute("href", "/labely/milion-plus");
  });

  test("listing používá tvar 0 výsledků, ne 0 výsledky", async ({ page }) => {
    await page.goto("/zanry");
    await fillSearch(page, "Hledat...", "zz-neexistujici-zanr-42");
    await expect(page.getByText("0 výsledků", { exact: true })).toBeVisible();
    await expect(page.getByText("Žádné výsledky")).toBeVisible();
  });
});

test.describe("Hledání — /hledat počty a stav", () => {
  test("přesný Strapo nepřepne počty podle oříznutých výsledků", async ({ page }) => {
    await page.goto("/hledat?q=Strapo");
    const all = page.getByRole("button", { name: /^Vše \(\d+\)$/ });
    const albums = page.getByRole("button", { name: /^Album \(\d+\)$/ });
    await expect(all).toBeVisible();
    await expect(albums).toBeVisible();

    const allCount = Number((await all.textContent())?.match(/\d+/)?.[0]);
    const albumCount = Number((await albums.textContent())?.match(/\d+/)?.[0]);
    expect(allCount).toBeGreaterThanOrEqual(albumCount);

    await albums.click();
    await expect(all).toBeVisible();
    await expect(page.getByRole("button", { name: /^Album \(\d+\)$/ })).toBeVisible();
    expect(Number((await all.textContent())?.match(/\d+/)?.[0])).toBe(allCount);
    expect(Number((await albums.textContent())?.match(/\d+/)?.[0])).toBe(albumCount);

    const cards = page.locator('a[href^="/alba/"]');
    await expect.poll(() => cards.count()).toBeGreaterThan(0);
    expect(await cards.count()).toBeLessThanOrEqual(albumCount);
  });

  test("po přepnutí kategorie lze přepnout na jinou bez ztráty filtrů", async ({ page }) => {
    await page.goto("/hledat?q=Yzomandias");
    const albums = page.getByRole("button", { name: /^Album \(\d+\)$/ });
    const tracks = page.getByRole("button", { name: /^Skladba \(\d+\)$/ });
    await expect(albums).toBeVisible();
    await expect(tracks).toBeVisible();
    await albums.click();
    await expect(page.locator('a[href^="/alba/"]').first()).toBeVisible();
    await tracks.click();
    await expect(page.locator('a[href^="/skladby/"]').first()).toBeVisible();
    await expect(albums).toBeVisible();
  });

  test("dotaz z URL lze smazat a jednopísmenný dotaz má vlastní stav", async ({ page }) => {
    const input = page.getByPlaceholder("Hledat umělce, alba, žánry, lokality...");
    await page.goto("/hledat?q=Strapo");
    await expect(input).toHaveValue("Strapo");
    await input.fill("");
    await expect(page.getByText("Začni psát pro vyhledávání")).toBeVisible();
    await input.fill("s");
    await expect(page.getByText("Napiš aspoň 2 znaky.")).toBeVisible();
  });
});

test.describe("Listing — pozdní odpovědi API", () => {
  test("pomalý starý dotaz nepřepíše rychlejší nový výsledek", async ({ page }) => {
    const requests: string[] = [];
    await page.route("**/api/listing?**", async (route) => {
      const query = new URL(route.request().url()).searchParams.get("q") ?? "";
      requests.push(query);
      await new Promise((resolve) => setTimeout(resolve, query === "reznik" ? 400 : 20));
      const isOld = query === "reznik";
      const item = {
        id: isOld ? "track_test-old" : "track_test-new",
        type: "track",
        slug: isOld ? "test-old" : "test-new",
        title: isOld ? "STARÝ VÝSLEDEK ŘEZNÍK" : "NOVÝ VÝSLEDEK GRIME",
        description: "",
        outbound: {},
      };
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [item], total: 1 }) });
    });

    await page.goto("/skladby");
    const input = page.getByPlaceholder("Hledat...");
    await input.fill("reznik");
    await expect.poll(() => requests.length).toBe(1);
    await input.fill("grime");

    await expect(page.getByText("NOVÝ VÝSLEDEK GRIME")).toBeVisible();
    await page.waitForTimeout(550);
    await expect(page.getByText("NOVÝ VÝSLEDEK GRIME")).toBeVisible();
    await expect(page.getByText("STARÝ VÝSLEDEK ŘEZNÍK")).toHaveCount(0);
  });
});

test.describe("Listing API — stejné výsledky jako UI", () => {
  test("diakritika nemění total", async ({ request }) => {
    const plain = await request.get("/api/listing?type=track&q=reznik");
    const accented = await request.get("/api/listing?type=track&q=%C5%99ezn%C3%ADk");
    expect(plain.ok()).toBeTruthy();
    expect(accented.ok()).toBeTruthy();
    const a = await plain.json();
    const b = await accented.json();
    expect(a.total).toBeGreaterThan(0);
    expect(b.total).toBe(a.total);
  });

  for (const limit of ["-20", "0", "abc", "Infinity"]) {
    test(`limit=${limit} je bezpečně ošetřen`, async ({ request }) => {
      const res = await request.get(`/api/listing?type=genre&limit=${limit}`);
      expect(res.ok()).toBeTruthy();
      const data = await res.json();
      expect(data.items.length).toBeGreaterThanOrEqual(1);
      expect(data.items.length).toBeLessThanOrEqual(10000);
    });
  }

  test("záporný offset se neprojeví useknutím výsledků", async ({ request }) => {
    const normal = await (await request.get("/api/listing?type=genre&limit=3")).json();
    const negative = await (await request.get("/api/listing?type=genre&limit=3&offset=-20")).json();
    expect(negative.items.map((i: { id: string }) => i.id)).toEqual(normal.items.map((i: { id: string }) => i.id));
  });
});
