#!/usr/bin/env node
/**
 * GSC Search Analytics přes API (service account = siteOwner 4rap.cz).
 *
 * Nahrazuje ruční export z XLSX, jakmile Google do nově ověřené property
 * doplní data. Dokud vrátí nula řádků, běží `npm run seo:gsc` (import XLSX).
 *
 *   node scripts/fetch-gsc-api.mjs [--days 90] [--site https://4rap.cz/]
 *
 * Výstup: reports/seo/gsc-api.json + shrnutí na stdout.
 * Exit 3 = API funguje, ale property ještě nemá data (není to chyba).
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const SITE = process.argv.includes("--site")
  ? process.argv[process.argv.indexOf("--site") + 1]
  : "https://4rap.cz/";
const DAYS = process.argv.includes("--days")
  ? Number(process.argv[process.argv.indexOf("--days") + 1])
  : 90;
const KEY =
  process.env.GOOGLE_APPLICATION_CREDENTIALS ||
  path.join(process.env.HOME ?? "", "Downloads/gen-lang-client-0476720600-67036e0b9ca7.json");
const OUT = path.join(process.cwd(), "reports/seo/gsc-api.json");

const b64url = (x) => Buffer.from(x).toString("base64url");

async function accessToken() {
  const key = JSON.parse(fs.readFileSync(KEY, "utf8"));
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(
    JSON.stringify({
      iss: key.client_email,
      scope: "https://www.googleapis.com/auth/webmasters.readonly",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  );
  const sig = crypto
    .createSign("RSA-SHA256")
    .update(`${header}.${claim}`)
    .sign(key.private_key, "base64url");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${header}.${claim}.${sig}`,
    }),
  });
  const json = await res.json();
  if (!json.access_token) throw new Error(`token: ${JSON.stringify(json)}`);
  return json.access_token;
}

const iso = (d) => d.toISOString().slice(0, 10);

async function main() {
  const token = await accessToken();
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

  const sites = await fetch("https://searchconsole.googleapis.com/webmasters/v3/sites", { headers });
  const list = (await sites.json()).siteEntry ?? [];
  const entry = list.find((s) => s.siteUrl === SITE);
  if (!entry) {
    console.error(`Property ${SITE} není v účtu. Dostupné: ${list.map((s) => s.siteUrl).join(", ")}`);
    process.exit(2);
  }

  const end = new Date(Date.now() - 2 * 86_400_000); // GSC má 2denní zpoždění
  const start = new Date(end.getTime() - DAYS * 86_400_000);

  const res = await fetch(
    `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITE)}/searchAnalytics/query`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        startDate: iso(start),
        endDate: iso(end),
        dimensions: ["page"],
        rowLimit: 5000,
        dataState: "all",
      }),
    },
  );
  const data = await res.json();
  if (!res.ok) {
    console.error("QUERY_FAIL", res.status, data.error?.message ?? "");
    process.exit(1);
  }

  const rows = data.rows ?? [];

  // Skutečný začátek dat (property může být nová a vracet prázdno i pro
  // požadované okno). Bez toho by měření považovalo požadovaný rozsah za data.
  let dataStart = null;
  let dataEnd = null;
  const dateRes = await fetch(
    `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITE)}/searchAnalytics/query`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        startDate: iso(start),
        endDate: iso(end),
        dimensions: ["date"],
        rowLimit: 500,
        dataState: "all",
      }),
    },
  );
  const dateData = await dateRes.json();
  const days = (dateData.rows ?? []).map((r) => r.keys[0]).sort();
  if (days.length > 0) {
    dataStart = days[0];
    dataEnd = days[days.length - 1];
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(
    OUT,
    `${JSON.stringify({ site: SITE, permission: entry.permissionLevel, range: { start: iso(start), end: iso(end) }, dataStart, dataEnd, rows, generatedAt: new Date().toISOString() }, null, 1)}\n`,
  );

  if (rows.length === 0) {
    console.log(
      `PRÁZDNO — ${SITE} (${entry.permissionLevel}) nemá za ${iso(start)}…${iso(end)} data. Nově ověřená property je dostane za 1–3 dny.`,
    );
    process.exit(3);
  }

  const clicks = rows.reduce((a, r) => a + r.clicks, 0);
  const impressions = rows.reduce((a, r) => a + r.impressions, 0);
  console.log(
    `OK — ${rows.length} URL, ${clicks} kliků, ${impressions} zobrazení, CTR ${((clicks / impressions) * 100).toFixed(2)} % → ${OUT}`,
  );
}

main().catch((e) => {
  console.error("FAIL", e.message);
  process.exit(1);
});
