import { expect, test } from "./fixtures";
import { readFileSync } from "node:fs";
import path from "node:path";

const STATIC_ROUTES = [
  "/", "/raperi", "/producenti", "/alba", "/skladby", "/zanry", "/styly",
  "/temata", "/nalady", "/labely", "/lokality", "/kolektivy", "/sceny",
  "/akce", "/clanky", "/rozhovory", "/tvrzeni", "/casova-osa", "/mapa",
  "/cesta", "/porovnat", "/hledat", "/zeptej-se",
];

const TYPE_ROUTE: Record<string, string> = {
  artist: "raperi", producer: "producenti", album: "alba", track: "skladby",
  genre: "zanry", style: "styly", theme: "temata", mood: "nalady",
  label: "labely", location: "lokality", collective: "kolektivy", scene: "sceny",
  article: "clanky", interview: "rozhovory", claim: "tvrzeni", event: "akce",
};

type CacheEntity = { id: string; type: string; slug: string; title: string; content?: string; extraMeta?: Record<string, unknown> };
const cachePath = path.join(process.cwd(), ".content-cache", "entities.json");
const entities = JSON.parse(readFileSync(cachePath, "utf8")) as Record<string, CacheEntity>;
const samples = Object.keys(TYPE_ROUTE).map((type) => {
  const candidates = Object.values(entities).filter(
    (entity) => entity.type === type && entity.slug && entity.extraMeta?.status !== "deprecated",
  );
  // Preferuj entitu s obsahem; test má poznat prázdný shell od skutečného detailu.
  return candidates.find((entity) => (entity.content ?? "").trim().length > 0) ?? candidates[0];
}).filter(Boolean);

test.describe("adversarial smoke — všechny hlavní routy", () => {
  // Mobilní interakce pokrývají specializované testy; crawl dvakrát neopakujeme.
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 768, "desktop crawl");

  for (const route of STATIC_ROUTES) {
    test(`${route} — žádná 4xx/5xx, prázdný shell ani runtime chyba`, async ({ page, baseURL }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(`console: ${message.text()}`);
      });
      page.on("response", (response) => {
        const url = new URL(response.url());
        if (url.origin === new URL(baseURL ?? "http://localhost:3114").origin && response.status() >= 400) {
          errors.push(`${response.status()} ${url.pathname}`);
        }
      });

      const response = await page.goto(route, { waitUntil: "domcontentloaded" });
      expect(response?.status(), route).toBeLessThan(400);
      await expect(page.locator("main").first()).toBeVisible();
      await expect(page.locator("h1").first(), `${route} nemá viditelný H1`).toBeVisible();
      expect(errors, errors.join("\n")).toEqual([]);
    });
  }
});

test.describe("adversarial smoke — jeden detail každého typu", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 768, "desktop crawl");

  for (const entity of samples) {
    test(`${entity.type}: ${entity.slug}`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const route = `/${TYPE_ROUTE[entity.type]}/${entity.slug}`;
      const response = await page.goto(route, { waitUntil: "domcontentloaded" });
      expect(response?.status(), route).toBeLessThan(400);
      await expect(page.locator("main").first()).toBeVisible();
      await expect(page.locator("h1").first()).toBeVisible();
      expect((await page.locator("main").first().innerText()).trim().length, `${route} je prázdný shell`).toBeGreaterThan(50);
      expect(errors, errors.join("\n")).toEqual([]);
    });
  }
});

test.describe("homepage link crawl", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 768, "desktop crawl");

  test("homepage interní odkazy nevedou na 404/500", async ({ page, request, baseURL }) => {
    test.setTimeout(120_000);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const hrefs = await page.locator('a[href^="/"]').evaluateAll((links) =>
    [...new Set(links.map((link) => (link as HTMLAnchorElement).getAttribute("href")!))]
      .filter((href) => !href.startsWith("/api/") && !href.startsWith("/_next/") && !href.includes("#")),
  );

  // Deterministický strop, aby změna počtu karet neprotáhla test do nekonečna.
  const checked = hrefs.slice(0, 80);
  expect(checked.length).toBeGreaterThan(10);
  const failures: string[] = [];
  for (const [index, href] of checked.entries()) {
    // Crawl 404 není zátěžový test — každý request izoluj od záměrného 60/min gate.
    const response = await request.get(new URL(href, baseURL).toString(), {
      headers: { "x-forwarded-for": `10.240.${Math.floor(index / 250)}.${(index % 250) + 1}` },
    });
    if (response.status() >= 400) failures.push(`${response.status()} ${href}`);
  }
    expect(failures, failures.join("\n")).toEqual([]);
  });
});
