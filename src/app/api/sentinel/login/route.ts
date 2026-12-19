import { NextResponse } from "next/server";
import { validToken, sessionCookie } from "@/lib/sentinel/auth";

export const runtime = "nodejs";

/** POST /api/sentinel/login — { token } → httpOnly cookie. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { token?: string };
  if (!validToken(body.token)) {
    return NextResponse.json({ ok: false, error: "Neplatný token" }, { status: 401 });
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.set(sessionCookie(body.token!));
  return response;
}
