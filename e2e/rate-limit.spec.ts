import { expect, test } from "./fixtures";

test.describe("Rate limit — kontrolovaný útok", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 768, "desktop only — jediný projekt");

  test("61. skutečné HTML načtení vrátí 429, Retry-After a cestu domů", async ({ request }) => {
    test.setTimeout(120_000);
    const headers = { "x-forwarded-for": "10.250.0.1" };
    for (let i = 1; i <= 60; i++) {
      const response = await request.get("/cesta", { headers });
      expect(response.status(), `HTML request ${i}`).toBe(200);
    }
    const limited = await request.get("/cesta", { headers });
    expect(limited.status()).toBe(429);
    expect(limited.headers()["retry-after"]).toBe("60");
    expect(await limited.text()).toContain("Zpět na domovskou stránku");
  });

  test("RSC prefetch nad 60 requestů nevyvolá uživatelské 429", async ({ request }) => {
    test.setTimeout(120_000);
    const headers = { "x-forwarded-for": "10.250.0.2", rsc: "1", "next-router-prefetch": "1", "next-url": "/" };
    for (let i = 1; i <= 65; i++) {
      const response = await request.get("/raperi", { headers });
      expect(response.status(), `RSC request ${i}`).not.toBe(429);
    }
  });

  test("31. API request vrátí JSON 429 s Retry-After", async ({ request }) => {
    const headers = { "x-forwarded-for": "10.250.0.3" };
    for (let i = 1; i <= 30; i++) {
      const response = await request.get("/api/listing?type=genre&limit=1", { headers });
      expect(response.status(), `API request ${i}`).toBe(200);
    }
    const limited = await request.get("/api/listing?type=genre&limit=1", { headers });
    expect(limited.status()).toBe(429);
    expect(limited.headers()["retry-after"]).toBe("60");
    expect(await limited.json()).toMatchObject({ error: expect.stringContaining("Too many requests") });
  });
});
