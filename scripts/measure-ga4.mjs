#!/usr/bin/env node
/**
 * Měření přes GA4 (4rap_meter) — organické relace na URL.
 *
 * Proč to existuje: GSC property `https://4rap.cz/` vznikla 22. 12. 2026 a
 * historii nemá, takže experimenty ze 23. 12. nešlo vyhodnotit. GA4 property
 * `4rap_meter` (536851282) ale měří od května 2026 a má **organické relace
 * na landing page** i za období před zásahem.
 *
 * Co to měří: jestli změna přivedla víc návštěv. Je to jiná metrika než CTR
 * (relace místo impresí), ale pro otázku „fungovalo to?" je to legitimní
 * a někdy i lepší — relace jsou to, co z toho reálně kápne.
 *
 *   npm run seo:measure:ga4                 # pre 30 dní před zásahem vs. od zásahu
 *   npm run seo:measure:ga4 -- --dry
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const ROOT = process.cwd();
const PROPERTY = process.env.GA4_PROPERTY_ID ?? "536851282";
const KEY =
  process.env.GOOGLE_APPLICATION_CREDENTIALS ||
  path.join(process.env.HOME ?? "", "Downloads/gen-lang-client-0476720600-67036e0b9ca7.json");
const COHORTS = path.join(ROOT, "reports/seo/measurement/cohorts.json");
const OUT_DIR = path.join(ROOT, "reports/seo/measurement");
const HISTORY = path.join(OUT_DIR, "history-ga4.csv");
const dry = process.argv.includes("--dry");

const norm = (raw) => {
  let p = String(raw ?? "").trim();
  p = p.replace(/^https?:\/\/[^/]+/i, "").split("?")[0];
  if (p === "" || p === "(not set)") return "/";
  if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
  return p;
};

async function token() {
  const key = JSON.parse(fs.readFileSync(KEY, "utf8"));
  const b = (x) => Buffer.from(x).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const h = b(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const c = b(
    JSON.stringify({
      iss: key.client_email,
      scope: "https://www.googleapis.com/auth/analytics.readonly",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  );
  const s = crypto.createSign("RSA-SHA256").update(`${h}.${c}`).sign(key.private_key, "base64url");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${h}.${c}.${s}`,
    }),
  });
  const j = await res.json();
  if (!j.access_token) throw new Error(`token: ${JSON.stringify(j).slice(0, 200)}`);
  return j.access_token;
}

/** Organické relace po landing page za dané okno. */
async function sessionsByPage(tok, startDate, endDate) {
  const res = await fetch(
    `https://analyticsdata.googleapis.com/v1beta/properties/${PROPERTY}:runReport`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        dateRanges: [{ startDate, endDate }],
        dimensions: [{ name: "landingPagePlusQueryString" }],
        metrics: [{ name: "sessions" }],
        dimensionFilter: {
          filter: {
            fieldName: "sessionDefaultChannelGroup",
            stringFilter: { value: "Organic Search" },
          },
        },
        limit: 10_000,
      }),
    },
  );
  const j = await res.json();
  if (j.error) throw new Error(j.error.message);
  const map = new Map();
  for (const row of j.rows ?? []) {
    const key = norm(row.dimensionValues[0].value);
    map.set(key, (map.get(key) ?? 0) + Number(row.metricValues[0].value));
  }
  return map;
}

const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000) + 1;
const iso = (d) => d.toISOString().slice(0, 10);
const shift = (isoDate, n) => {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
};

/** Poissonův interval spolehlivosti pro počet (jednoduchá aproximace). */
function poissonCI(n) {
  if (n <= 0) return [0, 3];
  const se = Math.sqrt(n);
  return [Math.max(0, n - 1.96 * se), n + 1.96 * se];
}

const main = async () => {
  const cfg = JSON.parse(fs.readFileSync(COHORTS, "utf8"));
  const experiment = (cfg.experiments ?? []).find((e) => e.startedAt && e.treatment);
  const changeDate = experiment?.startedAt ?? iso(new Date());
  const [py, pm, pd] = changeDate.split("-").map(Number);
  void py; void pm; void pd;

  // Pre: 30 dní před zásahem. Post: od zásahu do včerejška (GA4 má 1denní zpoždění).
  const preEnd = shift(changeDate, -1);
  const preStart = shift(preEnd, -29);
  const postStart = changeDate;
  const postEnd = shift(iso(new Date()), -1);
  const preDays = days(preStart, preEnd);
  const postDays = Math.max(1, days(postStart, postEnd));

  const tok = await token();
  const [pre, post] = await Promise.all([
    sessionsByPage(tok, preStart, preEnd),
    sessionsByPage(tok, postStart, postEnd),
  ]);

  const agg = (urls, map) =>
    urls.reduce((sum, u) => sum + (map.get(norm(u)) ?? 0), 0);

  const treated = new Set();
  for (const c of Object.values(cfg.cohorts)) {
    if (c.changedAt) for (const u of c.urls) treated.add(norm(u));
  }
  // Kontrola = netknuté URL, které mají v GA4 aspoň 20 relací v pre-okně.
  const controlPool = [...pre.keys()].filter((u) => !treated.has(u) && (pre.get(u) ?? 0) >= 5);

  const rows = [
    ["Profily (15) — treatment", cfg.cohorts.artists_changed.urls],
    ["Stránky (12) — treatment", cfg.cohorts.pages_changed.urls],
    ["Kontrolní pool (GA4)", controlPool],
  ].map(([label, urls]) => {
    const a = agg(urls, pre);
    const b = agg(urls, post);
    const aRate = a / preDays;
    const bRate = b / postDays;
    return { label, urls: urls.length, pre: a, post: b, preRate: aRate, postRate: bRate, delta: aRate > 0 ? bRate / aRate - 1 : null };
  });

  const ctrl = rows[2];

  // Sezónní past: Vánoce a Silvestr snižují návštěvnost plošně. Pokud post-okno
  // zasáhne 23. 12. – 2. 1., DiD je zkreslené a nedá se číst jako efekt změny.
  const holidayFrom = `${postStart.slice(0, 4)}-12-23`;
  const holidayTo = `${postStart.slice(0, 4)}-12-23`;
  const hitsHoliday =
    Date.parse(postStart) <= Date.parse("2026-12-31") &&
    Date.parse(postEnd) >= Date.parse(holidayFrom) &&
    Date.parse(postStart) <= Date.parse(`${Number(postStart.slice(0, 4)) + 1}-01-02`);
  void holidayTo;
  const lines = [
    `# Měření přes GA4 — organické relace (${PROPERTY})`,
    "",
    `Pre: ${preStart} … ${preEnd} (${preDays} dní) · Post: ${postStart} … ${postEnd} (${postDays} dní)`,
    "Metrika: **organické relace na landing page** (GA4). Není to CTR — je to návštěvnost.",
    "",
    hitsHoliday
      ? "\n> ⚠️ **Post-okno zasahuje Vánoce (23. 12. – 2. 1.).** Návštěvnost v tomhle období plošně padá, takže DiD nelze číst jako efekt změny. Počkej na okno mimo svátky."
      : "",
    "| Kohorta | URL | Pre relace | Post relace | Relace/den pre → post | Δ |",
    "|---|---:|---:|---:|---|---:|",
  ];
  for (const r of rows) {
    lines.push(
      `| ${r.label} | ${r.urls} | ${r.pre} | ${r.post} | ${r.preRate.toFixed(2)} → ${r.postRate.toFixed(2)} | ${
        r.delta == null ? "—" : `${(r.delta * 100).toFixed(1)} %`
      } |`,
    );
  }
  for (const [i, name] of [
    [0, "Profily"],
    [1, "Stránky"],
  ]) {
    const t = rows[i];
    if (t.delta != null && ctrl.delta != null) {
      const did = (1 + t.delta) / (1 + ctrl.delta) - 1;
      lines.push("", `**${name}: čistý efekt (DiD) = ${(did * 100).toFixed(1)} %**`);
    }
  }
  const [lo, hi] = poissonCI(rows[0].post);
  lines.push(
    "",
    `Poznámka: post-okno je zatím ${postDays} dní, takže interval spolehlivosti je široký (profily ${rows[0].post} relací, 95% CI ${Math.round(lo)}–${Math.round(hi)}). Čím delší okno, tím použitelnější číslo.`,
  );

  const report = `${lines.join("\n")}\n`;
  console.log(report);
  if (dry) return;

  const today = iso(new Date());
  fs.writeFileSync(
    path.join(OUT_DIR, `ga4-${today}.json`),
    `${JSON.stringify({ date: today, pre: { start: preStart, end: preEnd, days: preDays }, post: { start: postStart, end: postEnd, days: postDays }, rows }, null, 1)}\n`,
  );
  const header = "date,cohort,urls,pre_sessions,post_sessions,pre_rate,post_rate,delta";
  const prev = fs.existsSync(HISTORY)
    ? fs.readFileSync(HISTORY, "utf8").split("\n").filter((l) => l.trim() && !l.startsWith(`${today},`) && l !== header)
    : [];
  const newRows = rows.map(
    (r) => `${today},${r.label},${r.urls},${r.pre},${r.post},${r.preRate.toFixed(4)},${r.postRate.toFixed(4)},${r.delta == null ? "" : r.delta.toFixed(4)}`,
  );
  fs.writeFileSync(HISTORY, `${[header, ...prev, ...newRows].join("\n")}\n`);
  console.log(`Zapsáno: ga4-${today}.json + history-ga4.csv`);
};

main().catch((e) => {
  console.error("FAIL", e.message);
  process.exit(1);
});
