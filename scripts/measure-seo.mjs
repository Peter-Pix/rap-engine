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
const PAGES = path.join(ROOT, "reports/seo/gsc-pages.json");
const OUT_DIR = path.join(ROOT, "reports/seo/measurement");
const HISTORY = path.join(OUT_DIR, "history.csv");
const BASELINE = path.join(OUT_DIR, "baseline.json");
const dry = process.argv.includes("--dry");

const norm = (p) => (p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : p || "/");

function loadPages() {
  if (!fs.existsSync(PAGES)) {
    throw new Error(`Chybí ${PAGES} — spusť nejdřív "npm run seo:gsc".`);
  }
  const raw = JSON.parse(fs.readFileSync(PAGES, "utf8"));
  const rows = [...(raw.priorityA ?? [])];
  for (const key of ["rows", "pages"]) if (Array.isArray(raw[key])) rows.push(...raw[key]);
  const map = new Map();
  for (const r of rows) {
    if (!r?.path) continue;
    map.set(norm(r.path), {
      clicks: r.clicks ?? 0,
      impressions: r.impressions ?? 0,
      position: r.position ?? null,
    });
  }
  return map;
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
  const pages = loadPages();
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
    `Zdroj dat: \`${path.relative(ROOT, PAGES)}\` (GSC export ${cfg.baseline?.exportRange ?? "?"})`,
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

  if (!fs.existsSync(HISTORY)) {
    fs.writeFileSync(
      HISTORY,
      "date,cohort,urls,measured,clicks,impressions,ctr,position\n",
    );
  }
  const rows = Object.entries(results).map(
    ([key, r]) =>
      `${today},${key},${r.urls},${r.measured},${r.clicks},${r.impressions},${r.ctr.toFixed(6)},${
        r.position == null ? "" : r.position.toFixed(2)
      }`,
  );
  fs.appendFileSync(HISTORY, `${rows.join("\n")}\n`);
  console.log(`Zapsáno: ${path.relative(ROOT, path.join(OUT_DIR, `${today}.json`))} + history.csv`);
}

try {
  main();
} catch (e) {
  console.error("FAIL", e.message);
  process.exit(1);
}
