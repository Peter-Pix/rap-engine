import { test, expect } from "./fixtures";

/** AI UI bez závislosti na živém modelu: stream je řízený a deterministický. */
async function mockAskStream(page: import("./fixtures").Page, delay = 0) {
  let requests = 0;
  await page.route("**/api/ask", async (route) => {
    requests++;
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    await route.fulfill({
      status: 200,
      contentType: "text/event-stream",
      body: [
        `data: ${JSON.stringify({ token: "Yzomandias má v databázi několik spolupráci." })}`,
        `data: ${JSON.stringify({
          done: true,
          sources: [{ id: "artist_yzomandias", title: "Yzomandias", type: "artist", url: "/raperi/yzomandias" }],
          verified: true,
          refused: false,
          meta: { latencyMs: 12 },
        })}`,
        "",
      ].join("\n\n"),
    });
  });
  return () => requests;
}

test.describe("AI — /zeptej-se stránka", () => {
  test("načte se s hero a aktuálními guided chips", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const response = await page.goto("/zeptej-se");
    expect(response?.status()).toBeLessThan(400);
    await expect(page.locator("h1")).toContainText(/Zeptej se scény/i);
    await expect(page.getByRole("button", { name: /Kdo má nejvíc featů/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Kdo produkoval album Rapstar/ })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("stream odpovědi vykreslí text i klikatelný zdroj", async ({ page }) => {
    await mockAskStream(page);
    await page.goto("/zeptej-se");
    await page.getByRole("button", { name: /S kým nejvíc nahrál Yzomandias/ }).click();
    await expect(page.getByText("Yzomandias má v databázi několik spolupráci.")).toBeVisible();
    await expect(page.getByText("Zdroje", { exact: true })).toBeVisible();
    const source = page.getByRole("link", { name: /Yzomandias Rapper/ });
    await expect(source).toBeVisible();
    await expect(source).toHaveAttribute("href", "/raperi/yzomandias");
  });

  test("po odpovědi nabídne chytré follow-upy a nepoloží stejnou otázku dvakrát", async ({ page }) => {
    const requestCount = await mockAskStream(page);
    await page.goto("/zeptej-se");

    await page.getByRole("button", { name: /Kdo má nejvíc featů/ }).click();
    await expect(page.getByText("Yzomandias má v databázi několik spolupráci.")).toBeVisible();
    await expect(page.getByText("Co dál", { exact: true })).toBeVisible();

    const followUp = page.getByRole("button", { name: "Jaká alba Yzomandias vydal?" });
    await expect(followUp).toBeVisible();
    await followUp.click();

    await expect.poll(() => requestCount()).toBe(2);
    // Už položená otázka se nesmí nabízet znovu.
    await expect(page.getByRole("button", { name: "Kdo má nejvíc featů?" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Jaká alba Yzomandias vydal?" })).toHaveCount(0);
    await expect(page.getByText("Co dál", { exact: true })).toBeVisible();
  });

  test("dvojí submit v téže event smyčce pošle jen jeden AI request", async ({ page }) => {
    const requestCount = await mockAskStream(page, 100);
    await page.goto("/zeptej-se");
    const form = page.locator("form");
    await form.getByPlaceholder("Zeptej se na cokoliv…").fill("Odkud je Paulie Garand?");
    await form.evaluate((element) => {
      const htmlForm = element as HTMLFormElement;
      htmlForm.requestSubmit();
      htmlForm.requestSubmit();
    });
    await expect(page.getByText("Yzomandias má v databázi několik spolupráci.")).toBeVisible();
    expect(requestCount()).toBe(1);
  });

  test("prázdný dotaz odmítne API bez volání modelu", async ({ request }) => {
    const response = await request.post("/api/ask", { data: { question: "  " } });
    expect(response.status()).toBe(400);
  });
});

test.describe("AI — AskPanel (⌘⇧A)", () => {
  test("⌘⇧A otevře panel a Esc zavře", async ({ page, isMobile }) => {
    test.skip(isMobile, "Klávesová zkratka je desktop-only");
    await page.goto("/");
    await page.keyboard.press("ControlOrMeta+Shift+A");
    const dialog = page.getByRole("dialog", { name: /Zeptej se databáze/i });
    await expect(dialog).toBeVisible({ timeout: 5000 });
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden({ timeout: 5000 });
  });

  test("header odkaz Zeptej se vede na /zeptej-se", async ({ page, isMobile }) => {
    await page.goto("/");
    if (isMobile) await page.getByRole("button", { name: /menu|navigace/i }).first().click();
    const link = page.locator('a[href="/zeptej-se"]:visible').first();
    await expect(link).toBeVisible();
    await expect(link).toContainText(/Zeptej se/i);
    if (!isMobile) await expect(link).toContainText(/Experiment/i);
    await link.click();
    await expect(page).toHaveURL(/\/zeptej-se$/);
  });

  test("legacy /ask přesměruje na /zeptej-se", async ({ page }) => {
    await page.goto("/ask");
    await expect(page).toHaveURL(/\/zeptej-se$/);
  });

  test("UI uvádí zdroje a nejistotu, ne absolutní garanci bezchybnosti", async ({ page }) => {
    await page.goto("/zeptej-se");
    await expect(page.getByText(/AI nad databází/i)).toBeVisible();
    await expect(page.getByText(/u nejistoty ověř přiložený zdroj/i)).toBeVisible();
    await expect(page.getByText(/žádné halucinace/i)).toHaveCount(0);
  });
});
