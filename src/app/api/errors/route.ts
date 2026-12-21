import { NextResponse } from "next/server";
import { getPool } from "@/lib/sentinel/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/errors — sběr client-side chyb z error boundary do Sentinelu.
 * Best-effort: server nikdy nevrací 5xx kvůli logování samotnému.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    page?: string;
    message?: string;
    digest?: string;
    stack?: string;
  } | null;

  const message = typeof body?.message === "string" ? body.message.slice(0, 2000) : "";
  if (!message) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  try {
    const pool = getPool();
    await pool.query(
      `INSERT INTO sentinel.client_error (page, message, digest, stack)
       VALUES ($1, $2, $3, $4)`,
      [
        typeof body?.page === "string" ? body.page.slice(0, 500) : null,
        message,
        typeof body?.digest === "string" ? body.digest.slice(0, 200) : null,
        typeof body?.stack === "string" ? body.stack.slice(0, 5000) : null,
      ],
    );
  } catch (e) {
    console.error("[api/errors] log selhal:", e instanceof Error ? e.message : e);
  }

  return NextResponse.json({ ok: true });
}
