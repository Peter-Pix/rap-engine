/**
 * POST /api/artist-application — přihláška interpreta do databáze.
 *
 * Tělo (JSON):
 *   { name: string, city: string, email: string, birthYear?: string,
 *     releases: string, links?: string, photoUrl?: string, website?: string }
 *
 * Odesílá e-mail přes Resend na info@petrpiskacek.cz (ARTIST_APP_TO_EMAIL).
 * Bez RESEND_API_KEY vrací 503 (formulář pak ukáže fallback s přímým e-mailem).
 *
 * Ověřovací laťka (uvedená i ve formuláři): minimálně 2 vydaná alba
 * (nebo 15+ tracků) — jeden track se nepočítá.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const MAX_LEN = 4000;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 10;

// In-memory rate limit (per instance). Klíč = IP.
const hits = new Map<string, number[]>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const arr = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (arr.length >= MAX_PER_WINDOW) {
    hits.set(ip, arr);
    return true;
  }
  arr.push(now);
  hits.set(ip, arr);
  return false;
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function POST(request: Request): Promise<Response> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.FEEDBACK_FROM_EMAIL;

  if (!apiKey || !from) {
    return Response.json(
      { error: "Přihláška není nakonfigurována." },
      { status: 503 },
    );
  }

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "?";
  if (rateLimited(ip)) {
    return Response.json(
      { error: "Příliš mnoho požadavků, zkus to později." },
      { status: 429 },
    );
  }

  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 200) : "";
  const city = typeof body?.city === "string" ? body.city.trim().slice(0, 200) : "";
  const email = typeof body?.email === "string" ? body.email.trim().slice(0, 200) : "";
  const role = typeof body?.role === "string" ? body.role.trim().slice(0, 30) : "rapper";
  const realName = typeof body?.realName === "string" ? body.realName.trim().slice(0, 200) : "";
  const birthYear = typeof body?.birthYear === "string" ? body.birthYear.trim().slice(0, 10) : "";
  const birthDate = typeof body?.birthDate === "string" ? body.birthDate.trim().slice(0, 20) : "";
  const releases = typeof body?.releases === "string" ? body.releases.trim().slice(0, MAX_LEN) : "";
  const links = typeof body?.links === "string" ? body.links.trim().slice(0, 1000) : "";
  const photoUrl = typeof body?.photoUrl === "string" ? body.photoUrl.trim().slice(0, 500) : "";
  const website = typeof body?.website === "string" ? body.website : "";

  if (!name || !city || !email) {
    return Response.json(
      { error: "Chybí jméno, město nebo e-mail." },
      { status: 400 },
    );
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: "Neplatný e-mail." }, { status: 400 });
  }
  if (website) {
    // honeypot — bot vyplnil skryté pole, potichu zahodit
    return Response.json({ ok: true });
  }

  const to = process.env.ARTIST_APP_TO_EMAIL || "info@petrpiskacek.cz";

  const subject = `Přihláška: ${name} (${city})`;
  const ROLE_LABELS: Record<string, string> = {
    rapper: "Rapper",
    producent: "Producent",
    oboji: "Rapper + producent",
  };

  const text = [
    "Nová přihláška interpreta do databáze 4rap.cz",
    "",
    `Jméno: ${name}`,
    `Role: ${ROLE_LABELS[role] ?? role}`,
    `Město: ${city}`,
    realName ? `Občanské jméno: ${realName}` : "Občanské jméno: —",
    birthDate ? `Datum narození: ${birthDate}` : (birthYear ? `Rok narození: ${birthYear}` : "Narození: —"),
    `E-mail: ${email}`,
    "",
    "Co má vydanýho:",
    releases || "—",
    "",
    "Odkazy (Spotify/YouTube/…):",
    links || "—",
    photoUrl ? `Fotka: ${photoUrl}` : "Fotka: —",
    "",
    "→ Ověřit: aspoň 2 alba (nebo 15+ tracků) na streamech.",
  ].join("\n");

  try {
    const res = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        reply_to: email,
        subject,
        text,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.error("Resend error:", res.status, errText.slice(0, 300));
      return Response.json(
        { error: "E-mail se nepodařilo odeslat." },
        { status: 502 },
      );
    }
    return Response.json({ ok: true });
  } catch (e) {
    console.error("Artist application error:", e);
    return Response.json(
      { error: "E-mail se nepodařilo odeslat." },
      { status: 502 },
    );
  }
}
