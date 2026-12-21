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
    // UPC odmítnutého alba Jaydes se nesmí vrátit na stránku
    expect(text).not.toContain("197272233257");
  });

  test("deferred citlivé claimy nejsou dostupné přes přímou URL", async ({ page }) => {
    await page.goto("/tvrzeni/robin-zoot-careerfact-james-cole-0");
    await expect(page.getByText("James Cole označil Yza za Hitlera")).toHaveCount(0);
    await page.goto("/tvrzeni/pil-c-self-careerfact-klipp-jsem-tocil-a-bola-tam-ne");
    await expect(page.getByText(/fyzicky napadl ženu/)).toHaveCount(0);
  });

  test("časová osa uvádí u Tetrisu oba autory", async ({ page }) => {
    await page.goto("/casova-osa");
    const main = page.locator("main").first();
    await expect(main).toContainText("Tetris");
    await expect(main).toContainText(/Ektor · DJ Wich/);
  });

  test("DONE je společné album Colea a Idey se 15 skladbami a přesným datem", async ({ page }) => {
    await page.goto("/alba/done");
    const main = page.locator("main").first();
    await expect(main.locator('a[href="/raperi/idea"]').first()).toBeVisible();
    const text = await main.innerText();
    expect(text).toContain("15 skladeb");
    expect(text).toContain("25. dubna 2025");
    // zpětná vazba z profilu Idey
    await page.goto("/raperi/idea");
    await expect(page.locator('a[href="/alba/done"]').first()).toBeVisible();
  });

  test("PR4: VIBE má doložený kredit po nahrávce, Tetris přiznává mezeru", async ({ page }) => {
    // VIBE — nové album s kreditem z Supraphonline
    await page.goto("/alba/vibe");
    const album = page.locator("main").first();
    await expect(album.locator('a[href="/producenti/dj-kadr"]').first()).toBeVisible();
    await expect(album).toContainText("VS 0200-2");

    // Skladba VIBE — rap/produkce/hudba/text/mix
    await page.goto("/skladby/totally-nothin-vibe");
    const track = page.locator("main").first();
    await expect(track.locator('a[href="/producenti/dj-kadr"]').first()).toBeVisible();
    const trackText = await track.innerText();
    expect(trackText).toContain("Daniel Motl");
    expect(trackText).toContain("František Thiel");
    await expect(track.locator('a[href*="supraphonline.cz"]').first()).toBeVisible();

    // Tetris — produkce alba nedokazuje produkci nahrávek
    await page.goto("/alba/tetris");
    await expect(page.locator("main").first()).toContainText(/není doložena přímým kreditem/i);

    // Tréning — chybějící produkce musí být přiznaná + CTA na formulář
    await page.goto("/skladby/psh-trening");
    await expect(page.getByText(/Produkci zatím nemáme doloženou/i)).toBeVisible();
    await expect(page.locator('a[href="#feedback"]').first()).toBeVisible();
  });

  test("PR3: souběžné případy mají doplněné interprety a vazby", async ({ page }) => {
    // fifa-street: Robin Tent jako spoluautor
    await page.goto("/alba/fifa-street");
    await expect(page.locator('a[href="/raperi/robin-tent"]').first()).toBeVisible();
    // roadtrip: Viktor Sheen
    await page.goto("/alba/roadtrip");
    await expect(page.locator('a[href="/raperi/viktor-sheen"]').first()).toBeVisible();
    // painkillers: PTK + ROOFTOP ve tracklistu
    await page.goto("/alba/painkillers");
    await expect(page.locator('a[href="/raperi/ptk"]').first()).toBeVisible();
    const text = await page.locator("main").first().innerText();
    expect(text).toMatch(/ROOFTOP/i);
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
