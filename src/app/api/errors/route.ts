import { NextResponse } from "next/server";
import { getPool } from "@/lib/sentinel/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Jednoduchý per-IP limit, ať sběrný endpoint nezatopí jeden klient.
const RATE_MAX = 10;
const RATE_WINDOW_MS = 5 * 60 * 1000;
const hits = new Map<string, { count: number; resetAt: number }>();

function limited(ip: string): boolean {
  const now = Date.now();
  const rec = hits.get(ip);
  if (!rec || rec.resetAt < now) {
    hits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  rec.count += 1;
  return rec.count > RATE_MAX;
}

/** Odstraní query stringy z URL ve stacku (možné tokeny) a limituje délku. */
function scrub(value: string | null | undefined, max: number): string | null {
  if (typeof value !== "string") return null;
  const noQuery = value.replace(/https?:\/\/[^\s\)]+/g, (url) => url.split("?")[0]);
  return noQuery.slice(0, max);
}

/**
 * POST /api/errors — sběr client-side chyb z error boundary do Sentinelu.
 * Best-effort: server nikdy nevrací 5xx kvůli logování samotnému.
 * Retention 90 dní; limit 10 požadavků / 5 min / IP.
 */
export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (limited(ip)) {
    return NextResponse.json({ ok: false, error: "rate limited" }, { status: 429 });
  }

  const body = (await request.json().catch(() => null)) as {
    page?: string;
    message?: string;
    digest?: string;
    stack?: string;
  } | null;

  const message = scrub(body?.message, 2000);
  if (!message) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  try {
    const pool = getPool();
    await pool.query(
      `INSERT INTO sentinel.client_error (page, message, digest, stack)
       VALUES ($1, $2, $3, $4)`,
      [scrub(body?.page, 500), message, scrub(body?.digest, 200), scrub(body?.stack, 5000)],
    );
    // Údržba: starší než 90 dní pryč.
    await pool.query(`DELETE FROM sentinel.client_error WHERE ts < now() - interval '90 days'`);
  } catch (e) {
    console.error("[api/errors] log selhal:", e instanceof Error ? e.message : e);
  }

  return NextResponse.json({ ok: true });
}
