import { NextResponse } from "next/server";

export const runtime = "nodejs";

/** POST /api/sentinel/logout — smaže session cookie. Path musí odpovídat loginu. */
export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set("sentinel_session", "", { path: "/", maxAge: 0 });
  return response;
}
