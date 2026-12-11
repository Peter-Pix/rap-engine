import { NextRequest, NextResponse } from "next/server";

/**
 * Ochranná vrstva (edge middleware, zdarma na Vercel — bez Pro):
 *
 * 1. Geo-blok — mimo Evropu 403 (ČR + EU/EEA + CH + GB). Hlavička
 *    `x-vercel-ip-country` je na Vercelu dostupná na všech plánech.
 * 2. Blok AI crawlerů (GPTBot, ClaudeBot, CCBot, Bytespider, …) — 403.
 * 3. Měkký rate-limit na /api/* (in-memory, per-edge-isolate — slabý, ale
 *    bezpečný; skutečný globální limit = Upstash, viz poznámka dole).
 * 4. Bezpečnostní hlavičky.
 *
 * SEARCH_BOTS jsou vyňaté z geo-bloku, aby se nerozbilo SEO (Google/Bing
 * crawlerují z US IP adres). Až bude projekt globální, stačí rozšířit
 * ALLOWED_COUNTRIES.
 */

// ── Geo ────────────────────────────────────────────────────────────────
// EEA (EU27 + IS/LI/NO) + CH + GB. Rozšířit při globálním spuštění.
const ALLOWED_COUNTRIES = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE",
  "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT",
  "RO", "SK", "SI", "ES", "SE", "IS", "LI", "NO", "CH", "GB",
]);

// Vyhledávače — crawlerují z cizích IP, ale musí projet (SEO).
const SEARCH_BOTS = [
  "googlebot", "google-inspectiontool", "googleother", "adsbot-google",
  "bingbot", "msnbot", "duckduckbot", "yandexbot", "seznambot",
  "applebot", "slurp", "mojeek", "sogou", "exabot", "facebookexternalhit",
  "twitterbot", "linkedinbot", "pinterest", "discordbot", "slackbot",
  "whatsapp", "telegrambot", "viber",
];

// AI/škrabací crawleři — blokovat natvrdo (jen skutečné boty, NE generické
// HTTP klienty jako curl/wget — ty může legitimně používat /api/v1/* s API key).
const AI_CRAWLERS = [
  "gptbot", "chatgpt-user", "oai-searchbot", "claudebot", "anthropic-ai",
  "claude-web", "perplexitybot", "bytespider", "bytedance", "amazonbot",
  "ccbot", "google-extended", "cohere-ai", "diffbot", "imagesiftbot",
  "omgili", "omgilibot", "facebookbot", "meta-externalagent", "metainspector",
  "mistralai", "barkrowler", "petalbot", "timpi", "sidetrade", "magpie-crawler",
];

// ── Rate limit (soft, in-memory) ───────────────────────────────────────
const RATE_WINDOW_MS = 60_000; // 1 min
const RATE_MAX = 120; // max requestů / okno / IP na /api/*
const apiHits = new Map<string, { count: number; resetAt: number }>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const rec = apiHits.get(ip);
  if (!rec || rec.resetAt < now) {
    apiHits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  rec.count += 1;
  if (rec.count > RATE_MAX) return true;
  // udrž mapu malou
  if (apiHits.size > 5000) {
    for (const [k, v] of apiHits) if (v.resetAt < now) apiHits.delete(k);
  }
  return false;
}

function uaContains(ua: string, needles: string[]): boolean {
  const u = ua.toLowerCase();
  return needles.some((n) => u.includes(n));
}

function blocked(message: string, status = 403): NextResponse {
  return new NextResponse(
    `<!doctype html><html lang="cs"><meta charset="utf-8"><body style="font-family:system-ui;background:#0b0b0b;color:#eee;display:grid;place-items:center;height:100vh;margin:0"><p style="max-width:40ch;text-align:center;line-height:1.5">${message}</p></body></html>`,
    {
      status,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    },
  );
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const ua = request.headers.get("user-agent") || "";
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const country = request.headers.get("x-vercel-ip-country")?.toUpperCase() || "";

  const isApi = pathname.startsWith("/api/");

  // 1) AI crawler → blok vždy (i z EU).
  if (uaContains(ua, AI_CRAWLERS)) {
    return blocked("Automatizovaný sběr obsahu zde není povolen.", 403);
  }

  // 2) Geo-blok mimo Evropu (s výjimkou vyhledávačů).
  const isSearchBot = uaContains(ua, SEARCH_BOTS);
  if (country && !isSearchBot && !ALLOWED_COUNTRIES.has(country)) {
    return blocked("Tento web je dostupný pouze v Evropě.", 403);
  }

  // 3) Měkký rate-limit na API.
  if (isApi && rateLimited(ip)) {
    return Response.json(
      { error: "Too many requests. Zpomal." },
      { status: 429, headers: { "Retry-After": "60" } },
    );
  }

  // 4) Pokračuj (bezpečnostní hlavičky řeší next.config.ts headers()).
  return NextResponse.next();
}

export const config = {
  // Všechny stránky + API, kromě statických assetů (ty data nenesou).
  matcher: ["/((?!_next|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff2?|ttf|eot|mp3|mp4|webm|pdf)$).*)"],
};
