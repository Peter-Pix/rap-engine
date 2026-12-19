import { NextResponse } from "next/server";

export const runtime = "nodejs";

/** POST /api/sentinel/logout — smaže session cookie. */
export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set("sentinel_session", "", { path: "/sentinel", maxAge: 0 });
  return response;
}
