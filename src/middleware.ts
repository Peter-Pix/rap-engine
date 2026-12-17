import { NextRequest, NextResponse } from "next/server";

/**
 * Anti-scrape vrstva (edge middleware, zdarma — bez Vercel Pro).
 *
 * STRATEGIE: žádný geo-blok, žádný blok AI/search agentů (chceme, aby nás
 * citovali). Jen **rate-limit per IP** — aby nikdo nemohl hromadně stáhnout
 * celý graf, ať je odkudkoli. Čech v Americe i AI agent projdou, bulkový
 * scraper narazí na 429.
 *
 * Poznámka: in-memory counter je per-edge-isolate → měkký limit (zpomalí
 * rychlý scrape, nezachytí pomalý „low-and-slow" crawl). Pro skutečný
 * globální limit + detekci „země X najednou > ČR" je potřeba Upstash
 * (free tier) — viz README/poznámka. Tady je to bezpečná, bez-závislostní
 * základní vrstva, která nikdy neomezí běžného člověka.
 */

// ── Geo-blok datacentrových bot zemí (žádná legit CZ/SK rap audience) ──
// Singapur = datacentrový scraper (direct + dávky + nulová engagement, 70 % trafficu).
// Přidávat jen země s jasně nulovým legitimním publikem, ne „celý svět" —
// chceme, aby Čech v zahraničí i AI/search agenti (citují nás) prošli.
// Kandidáti k případnému přidání: CN (Čína), IN (Indie), VN (Vietnam), HK.
const BLOCKED_COUNTRIES = new Set(["SG"]);

function blocked(message: string, status = 403): NextResponse {
  return new NextResponse(
    `<!doctype html><html lang="cs"><meta charset="utf-8"><body style="font-family:system-ui;background:#0b0b0b;color:#eee;display:grid;place-items:center;height:100vh;margin:0"><p style="max-width:42ch;text-align:center;line-height:1.5">${message}</p></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );
}

// ── Rate limit (in-memory, sliding okno per IP) ────────────────────────
const WINDOW_MS = 60_000; // 1 minuta

// Běžný člověk nikdy nedá 60 stránek/min ani 30 API volání/min.
// (přiškrceno na polovinu — chytí rychlý scrape, normální provoz neomezí)
const PAGE_MAX = 60; // stránky (HTML) / min / IP
const API_MAX = 30; // /api/* / min / IP

interface HitRec {
  page: number;
  api: number;
  resetAt: number;
}
const hits = new Map<string, HitRec>();

function clientIp(req: NextRequest): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "unknown";
}

function limited(req: NextRequest, isApi: boolean): boolean {
  const ip = clientIp(req);
  const now = Date.now();
  const rec = hits.get(ip);

  if (!rec || rec.resetAt < now) {
    hits.set(ip, {
      page: isApi ? 0 : 1,
      api: isApi ? 1 : 0,
      resetAt: now + WINDOW_MS,
    });
    return false;
  }

  if (isApi) rec.api += 1;
  else rec.page += 1;

  // udržuj mapu malou (max ~10k aktivních IP)
  if (hits.size > 10_000) {
    for (const [k, v] of hits) if (v.resetAt < now) hits.delete(k);
  }

  return isApi ? rec.api > API_MAX : rec.page > PAGE_MAX;
}

export function middleware(request: NextRequest) {
  const isApi = request.nextUrl.pathname.startsWith("/api/");

  // Geo-blok: datacentrový bot země (Singapur) → 403.
  const country = request.headers.get("x-vercel-ip-country")?.toUpperCase() || "";
  if (BLOCKED_COUNTRIES.has(country)) {
    return blocked("Tento web není dostupný z vaší země.", 403);
  }

  // RSC / client-prefetch requesty NEpočítáme do rate limitu: stránka s mnoha
  // odkazy (např. /raperi = 100 karet) spustí desítky prefetchů naráz → falešný
  // 429, který odrazuje reálné uživatele. Scrapery RSC hlavičku neposílají.
  // Next 16 spolkne rsc / next-router-prefetch / _rsc ještě před middlewarem.
  // `next-url` na router requestech zůstává — bez něj se prefetch počítal jako
  // nové HTML načtení a listing s desítkami odkazů vyvolal falešné 429.
  const isRsc =
    request.headers.get("rsc") === "1" ||
    request.headers.get("next-router-prefetch") === "1" ||
    request.headers.get("next-url") !== null ||
    request.nextUrl.searchParams.has("_rsc");

  if (!isRsc && limited(request, isApi)) {
    if (isApi) {
      return Response.json(
        { error: "Too many requests. Zpomal." },
        { status: 429, headers: { "Retry-After": "60" } },
      );
    }
    return new NextResponse(
      "<!doctype html><html lang=\"cs\"><meta charset=\"utf-8\"><body style=\"font-family:system-ui;background:#0b0b0b;color:#eee;display:grid;place-items:center;height:100vh;margin:0\"><main style=\"max-width:46ch;text-align:center;line-height:1.5;padding:24px\"><p>Příliš rychlé procházení. Zkus to znovu za minutu.</p><p><a href=\"/\" style=\"color:#e0a63c;text-decoration:underline\">Zpět na domovskou stránku</a></p></main></body></html>",
      { status: 429, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "60" } },
    );
  }
  return NextResponse.next();
}

export const config = {
  // Všechny stránky + API, kromě statických assetů (ty data nenesou).
  matcher: ["/((?!_next|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff2?|ttf|eot|mp3|mp4|webm|pdf)$).*)"],
};
