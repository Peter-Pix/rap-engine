#!/usr/bin/env node
/**
 * Měření SEO experimentů.
 *
 * Co dělá:
 *  1. Vezme aktuální page-level data z GSC API (nebo z XLSX exportu, když API
 *     ještě nemá data).
 *  2. Spočítá metriky pro každou kohortu z `reports/seo/measurement/cohorts.json`.
 *  3. Porovná je s baseline (stav před zásahem) — absolutně i relativně.
 *  4. Zapíše snapshot do `reports/seo/measurement/<datum>.json` a jeden řádek
 *     do `history.csv`, aby šel trend kreslit časem.
 *  5. Vypíše markdown report na stdout (pro chat nebo ruční kontrolu).
 *
 *   npm run seo:measure                # změří a zapíše
 *   npm run seo:measure -- --dry       # jen vypíše, nic nezapisuje
 *
 * Proč vlastní skript: GSC API dává page-level čísla, ale ne kohorty. A bez
 * baseline se nedá říct, jestli se něco hnulo, nebo je to šum.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const COHORTS = path.join(ROOT, "reports/seo/measurement/cohorts.json");
// Priorita zdrojů: živé GSC API → plný XLSX export (1 000 URL) → priority A.
// `gsc-pages.json` obsahuje jen 46 URL, takže na kontrolní skupiny nestačí.
const SOURCES = [
  path.join(ROOT, "reports/seo/gsc-api.json"),
  path.join(ROOT, "reports/seo/gsc-all-pages.json"),
  path.join(ROOT, "reports/seo/gsc-pages.json"),
];
const OUT_DIR = path.join(ROOT, "reports/seo/measurement");
const HISTORY = path.join(OUT_DIR, "history.csv");
const BASELINE = path.join(OUT_DIR, "baseline.json");
const dry = process.argv.includes("--dry");

const norm = (p) => (p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : p || "/");

function loadPages() {
  const used = [];
  let rows = [];
  for (const file of SOURCES) {
    if (!fs.existsSync(file)) continue;
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    const list = Array.isArray(raw.pages) ? raw.pages : Array.isArray(raw.rows) ? raw.rows : (raw.priorityA ?? []);
    if (!Array.isArray(list) || list.length === 0) continue;
    // GSC API vrací `keys: [url]` místo `path` — sjednotíme.
    const normalized = list.map((r) => ({
      path: r.path ?? (Array.isArray(r.keys) ? r.keys[0] : undefined),
      clicks: r.clicks ?? 0,
      impressions: r.impressions ?? 0,
      position: r.position ?? null,
    })).filter((r) => r.path);
    if (normalized.length === 0) continue;
    rows = normalized;
    used.push(`${path.basename(file)} (${normalized.length} URL)`);
    break;
  }
  if (rows.length === 0) {
    throw new Error(`Žádný datový zdroj — spusť "npm run seo:gsc" nebo "npm run seo:gsc:api".`);
  }
  const map = new Map();
  for (const r of rows) {
    map.set(norm(r.path), {
      clicks: r.clicks ?? 0,
      impressions: r.impressions ?? 0,
      position: r.position ?? null,
    });
  }
  return { map, used };
}

function aggregate(urls, pages) {
  let clicks = 0;
  let impressions = 0;
  let posWeighted = 0;
  let posImpressions = 0;
  const missing = [];
  for (const url of urls) {
    const row = pages.get(norm(url));
    if (!row) {
      missing.push(url);
      continue;
    }
    clicks += row.clicks;
    impressions += row.impressions;
    if (row.position != null) {
      posWeighted += row.position * row.impressions;
      posImpressions += row.impressions;
    }
  }
  return {
    clicks,
    impressions,
    ctr: impressions > 0 ? clicks / impressions : 0,
    position: posImpressions > 0 ? posWeighted / posImpressions : null,
    urls: urls.length,
    measured: urls.length - missing.length,
    missing,
  };
}

const pct = (v) => `${(v * 100).toFixed(3)} %`;
const delta = (now, before) => {
  if (!before) return "—";
  const d = ((now - before) / before) * 100;
  return `${d >= 0 ? "+" : ""}${d.toFixed(1)} %`;
};

function main() {
  const cfg = JSON.parse(fs.readFileSync(COHORTS, "utf8"));
  const { map: pages, used } = loadPages();
  const today = new Date().toISOString().slice(0, 10);

  const results = {};
  for (const [key, cohort] of Object.entries(cfg.cohorts)) {
    results[key] = {
      label: cohort.label,
      ...aggregate(cohort.urls, pages),
    };
  }

  // ── Baseline vs. aktuální stav ────────────────────────────────────────
  //
  // POZOR na metodiku: kontrolní skupina byla vybraná PROTO, že měla vysoké
  // CTR. Srovnávat treatment vs control napříč stránkami je proto zkreslené
  // (selection on the outcome) a vychází „kontrola je 17× lepší".
  //
  // Správné srovnání je **v čase**: každá kohorta proti svému vlastnímu
  // baseline. Kontrola slouží jen k odečtení vnějších vlivů (sezóna, změna
  // algoritmu) — difference-in-differences.
  const baseline = fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, "utf8")) : null;

  const lines = [
    `# Měření SEO — ${today}`,
    "",
    `Zdroj dat: ${used.join(" → ")} (GSC export ${cfg.baseline?.exportRange ?? "?"})`,
    baseline
      ? `Baseline: snapshot z ${baseline.date}.`
      : `Baseline se právě zakládá — další běh už ukáže posun.`,
    "",
    "| Kohorta | URL | Kliky | Zobrazení | CTR | Δ CTR vs baseline | Pozice | Δ pozice |",
    "|---|---:|---:|---:|---:|---:|---:|---:|",
  ];

  for (const [key, r] of Object.entries(results)) {
    const b = baseline?.results?.[key];
    const dCtr = b ? delta(r.ctr, b.ctr) : "—";
    const dPos =
      b && b.position != null && r.position != null
        ? `${r.position - b.position >= 0 ? "+" : ""}${(r.position - b.position).toFixed(2)}`
        : "—";
    lines.push(
      `| ${r.label} | ${r.measured}/${r.urls} | ${r.clicks} | ${r.impressions} | ${pct(r.ctr)} | ${dCtr} | ${
        r.position == null ? "—" : r.position.toFixed(2)
      } | ${dPos} |`,
    );
  }

  // Difference-in-differences: (treatment po − před) − (control po − před).
  for (const exp of cfg.experiments ?? []) {
    if (!exp.treatment || !exp.control) continue;
    const t = results[exp.treatment];
    const c = results[exp.control];
    if (!t || !c) continue;
    const bt = baseline?.results?.[exp.treatment];
    const bc = baseline?.results?.[exp.control];
    if (!bt || !bc) {
      lines.push("", `**${exp.id}** — baseline ještě není, první měření nic neříká.`);
      continue;
    }
    const tDelta = (t.ctr - bt.ctr) / (bt.ctr || 1);
    const cDelta = (c.ctr - bc.ctr) / (bc.ctr || 1);
    const did = ((1 + tDelta) / (1 + cDelta) - 1) * 100;
    lines.push(
      "",
      `**${exp.id}** — hypotéza: ${exp.hypothesis}`,
      `- treatment: ${pct(bt.ctr)} → ${pct(t.ctr)} (${delta(t.ctr, bt.ctr)})`,
      `- control: ${pct(bc.ctr)} → ${pct(c.ctr)} (${delta(c.ctr, bc.ctr)})`,
      `- **čistý efekt (DiD): ${did >= 0 ? "+" : ""}${did.toFixed(1)} %**`,
    );
  }

  const missing = Object.entries(results)
    .filter(([, r]) => r.missing.length > 0)
    .map(([k, r]) => `- ${k}: ${r.missing.join(", ")}`);
  if (missing.length) {
    lines.push("", "## URL bez dat v exportu", ...missing);
  }

  const report = `${lines.join("\n")}\n`;
  console.log(report);

  if (dry) return;

  fs.mkdirSync(OUT_DIR, { recursive: true });

  // První běh = založení baseline. Tím se „před" zafixuje a další běhy měří posun.
  if (!baseline) {
    fs.writeFileSync(BASELINE, `${JSON.stringify({ date: today, results }, null, 1)}\n`);
    console.log(`Baseline založen: ${path.relative(ROOT, BASELINE)} (${today})`);
  }

  fs.writeFileSync(path.join(OUT_DIR, `${today}.json`), `${JSON.stringify({ date: today, results }, null, 1)}\n`);

  const header = "date,cohort,urls,measured,clicks,impressions,ctr,position";
  // Idempotence: když se skript pustí dvakrát za den, nesmí vzniknout duplicity.
  // Řádky dnešního data se nahradí, historie zůstane.
  const previous = fs.existsSync(HISTORY)
    ? fs
        .readFileSync(HISTORY, "utf8")
        .split("\n")
        .filter((line) => line.trim() !== "" && !line.startsWith(`${today},`) && line !== header)
    : [];
  const rows = Object.entries(results).map(
    ([key, r]) =>
      `${today},${key},${r.urls},${r.measured},${r.clicks},${r.impressions},${r.ctr.toFixed(6)},${
        r.position == null ? "" : r.position.toFixed(2)
      }`,
  );
  fs.writeFileSync(HISTORY, `${[header, ...previous, ...rows].join("\n")}\n`);
  console.log(`Zapsáno: ${path.relative(ROOT, path.join(OUT_DIR, `${today}.json`))} + history.csv`);
}

try {
  main();
} catch (e) {
  console.error("FAIL", e.message);
  process.exit(1);
}
