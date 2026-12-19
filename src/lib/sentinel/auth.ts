import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { timingSafeEqual } from "node:crypto";

/**
 * Auth pro Data Integrity Center. Žádné účty — jeden operátorský token
 * z env (SENTINEL_ADMIN_TOKEN) v httpOnly cookie. Porovnání constant-time.
 */
const COOKIE = "sentinel_session";

export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function validToken(token: string | null | undefined): boolean {
  const expected = process.env.SENTINEL_ADMIN_TOKEN;
  if (!expected || !token) return false;
  return safeEqual(token, expected);
}

export async function isAuthed(): Promise<boolean> {
  const store = await cookies();
  return validToken(store.get(COOKIE)?.value);
}

export async function requireAuth(): Promise<void> {
  if (!(await isAuthed())) {
    redirect("/sentinel/login");
  }
}

export function sessionCookie(token: string) {
  return {
    name: COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  };
}

export const SENTINEL_NOINDEX: { robots: { index: false; follow: false } } = {
  robots: { index: false, follow: false },
};
