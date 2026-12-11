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
  if (limited(request, isApi)) {
    if (isApi) {
      return Response.json(
        { error: "Too many requests. Zpomal." },
        { status: 429, headers: { "Retry-After": "60" } },
      );
    }
    return new NextResponse(
      "<!doctype html><html lang=\"cs\"><meta charset=\"utf-8\"><body style=\"font-family:system-ui;background:#0b0b0b;color:#eee;display:grid;place-items:center;height:100vh;margin:0\"><p style=\"max-width:42ch;text-align:center;line-height:1.5\">Příliš rychlé procházení. Zpomal a zkus to znovu za minutu.</p></body></html>",
      { status: 429, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
    );
  }
  return NextResponse.next();
}

export const config = {
  // Všechny stránky + API, kromě statických assetů (ty data nenesou).
  matcher: ["/((?!_next|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff2?|ttf|eot|mp3|mp4|webm|pdf)$).*)"],
};
