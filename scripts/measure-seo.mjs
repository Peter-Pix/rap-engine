#!/usr/bin/env node
/**
 * Měření SEO experimentů — v2 (statisticky poctivá verze).
 *
 * Proč v2: první verze měřila špatně v pěti věcech, které by o měsíc později
 * znamenaly špatná čísla:
 *
 *  1. **Ručně vybraná kontrola o 5 stránkách** měla 1 049 impresí za půl roku
 *     (5,7/den). Jako kontrola nestačí — interval spolehlivosti byl ±1,4 pb.
 *     → kontrola se bere jako **pool všech netknutých stránek** (imp ≥ 50).
 *  2. **Baseline 183 dní vs. budoucí okno 7 dní** — srovnávat sumy nejde.
 *     → vše se normalizuje na **poměry za den** a okna se evidují.
 *  3. **Bez nejistoty.** Rozdíl 0,02 pb je šum, ne výsledek.
 *     → Wilsonův interval spolehlivosti + minimální detekovatelný efekt (MDE).
 *  4. **CTR jako jediná metrika.** CTR závisí na pozici; když Google přehodnotí
 *     pozici, CTR se hne i bez našeho zásahu. → hlásí se kliky, imprese, CTR
 *     i pozice, a primární metrika jsou **kliky za den**.
 *  5. **Kontrolní skupina mohla být kontaminovaná.** → kontrola se počítá
 *     z URL, které nejsou v žádné treatment kohortě, a pool se **zamrazí**
 *     při založení baseline, aby se mezi běhy neměnil.
 *
 *   npm run seo:measure              # změří, zapíše snapshot + historii
 *   npm run seo:measure -- --dry     # jen vypíše
 *   npm run seo:measure -- --rebase  # zahodí baseline a založí nový (pozor!)
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const COHORTS = path.join(ROOT, "reports/seo/measurement/cohorts.json");
const OUT_DIR = path.join(ROOT, "reports/seo/measurement");
const BASELINE = path.join(OUT_DIR, "baseline.json");
const HISTORY = path.join(OUT_DIR, "history.csv");
const dry = process.argv.includes("--dry");
const rebase = process.argv.includes("--rebase");

const SOURCES = [
  path.join(ROOT, "reports/seo/gsc-api.json"),
  path.join(ROOT, "reports/seo/gsc-all-pages.json"),
  path.join(ROOT, "reports/seo/gsc-pages.json"),
];

/**
 * Normalizace URL na cestu. GSC API vrací absolutní URL
 * (`https://4rap.cz/raperi/calin`), kohorty mají cesty (`/raperi/calin`).
 * Bez tohohle se cohorty nespárovaly a všechno vyšlo jako nula. (27. 12. 2026)
 */
const norm = (raw) => {
  let p = String(raw ?? "").trim();
  p = p.replace(/^https?:\/\/[^/]+/i, "");
  if (p === "") return "/";
  if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
  return p;
};
const pct = (v) => `${(v * 100).toFixed(3)} %`;

// ── Data ────────────────────────────────────────────────────────────────

function loadPages() {
  for (const file of SOURCES) {
    if (!fs.existsSync(file)) continue;
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    const list = Array.isArray(raw.pages) ? raw.pages : Array.isArray(raw.rows) ? raw.rows : raw.priorityA ?? [];
    const rows = list
      .map((r) => ({
        path: r.path ?? (Array.isArray(r.keys) ? r.keys[0] : undefined),
        clicks: r.clicks ?? 0,
        impressions: r.impressions ?? 0,
        position: r.position ?? null,
      }))
      .filter((r) => r.path);
    if (rows.length === 0) continue;

    // Délka a hranice okna: z API známe rozsah, u XLSX exportu je pevně daný.
    let days = raw.windowDays ?? null;
    // Skutečný rozsah dat má přednost před požadovaným oknem.
    let start = raw.dataStart ?? raw.range?.start ?? null;
    let end = raw.dataEnd ?? raw.range?.end ?? null;
    if (!days && start && end) {
      days = Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;
    }
    return {
      map: new Map(rows.map((r) => [norm(r.path), r])),
      rows,
      used: `${path.basename(file)} (${rows.length} URL)`,
      days,
      start,
      end,
    };
  }
  throw new Error('Žádný datový zdroj — spusť "npm run seo:gsc" nebo "npm run seo:gsc:api".');
}

// ── Statistika ───────────────────────────────────────────────────────────

/** Wilsonův interval spolehlivosti pro podíl (CTR). */
function wilson(clicks, impressions, z = 1.96) {
  if (impressions <= 0) return null;
  const p = clicks / impressions;
  const den = 1 + (z * z) / impressions;
  const centre = (p + (z * z) / (2 * impressions)) / den;
  const half = (z * Math.sqrt((p * (1 - p)) / impressions + (z * z) / (4 * impressions * impressions))) / den;
  return { p, low: Math.max(0, centre - half), high: Math.min(1, centre + half) };
}

/** Minimální relativní změna CTR, kterou lze odlišit od šumu (80 % síla, α=0,05). */
function mdeRelative(clicks, impressions) {
  if (impressions <= 0 || clicks <= 0) return null;
  const p = clicks / impressions;
  const se = Math.sqrt((p * (1 - p)) / impressions);
  return (2.8 * se) / p;
}

function aggregate(urls, map) {
  let clicks = 0;
  let impressions = 0;
  let posW = 0;
  let posImp = 0;
  let measured = 0;
  for (const url of urls) {
    const row = map.get(norm(url));
    if (!row) continue;
    measured += 1;
    clicks += row.clicks;
    impressions += row.impressions;
    if (row.position != null && row.impressions > 0) {
      posW += row.position * row.impressions;
      posImp += row.impressions;
    }
  }
  const ci = wilson(clicks, impressions);
  return {
    urls: urls.length,
    measured,
    clicks,
    impressions,
    ctr: impressions > 0 ? clicks / impressions : 0,
    ctrLow: ci?.low ?? null,
    ctrHigh: ci?.high ?? null,
    mde: mdeRelative(clicks, impressions),
    position: posImp > 0 ? posW / posImp : null,
  };
}

/** Pool netknutých stránek — kontrola, která má dost dat. */
function buildControlPool(rows, treated, minImpressions) {
  return rows
    .filter((r) => !treated.has(norm(r.path)) && r.impressions >= minImpressions)
    .map((r) => norm(r.path))
    .sort();
}

// ── Main ─────────────────────────────────────────────────────────────────

function main() {
  const cfg = JSON.parse(fs.readFileSync(COHORTS, "utf8"));
  const { map, rows, used, days: sourceDays, start: srcStart, end: srcEnd } = loadPages();
  const today = new Date().toISOString().slice(0, 10);

  const treated = new Set();
  for (const c of Object.values(cfg.cohorts)) {
    if (c.changedAt) for (const u of c.urls) treated.add(norm(u));
  }

  const minImp = cfg.controlPool?.minImpressions ?? 50;
  let baseline = !rebase && fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, "utf8")) : null;

  // Pool se zamrazí při založení baseline — jinak by se kontrola mezi běhy měnila.
  const controlPool = baseline?.controlPool ?? buildControlPool(rows, treated, minImp);

  const results = {};
  for (const [key, cohort] of Object.entries(cfg.cohorts)) {
    results[key] = { label: cohort.label, ...aggregate(cohort.urls, map) };
  }
  results.control_pool = {
    label: `Kontrolní pool — netknuté stránky (imp ≥ ${minImp})`,
    ...aggregate(controlPool, map),
  };

  const baseDays = baseline?.windowDays ?? cfg.baseline?.windowDays ?? 183;
  const nowDays = sourceDays ?? cfg.baseline?.windowDays ?? 183;

  // ── Pojistka: property bez historie ───────────────────────────────────
  //
  // Ověřená property `https://4rap.cz/` začala sbírat data 22. 12. 2026 a
  // historii NEMÁ. Baseline je přitom z XLSX exportu z PetrovY property
  // (16. 6. – 15. 12.). Srovnávat tato dvě čísla by dalo nesmysl (poměr 0,04).
  // Když aktuální okno nezačíná před koncem baseline, DiD se nespočítá.
  const baselineEnd = baseline?.windowEnd ?? cfg.baseline?.windowEnd ?? null;
  const noOverlap =
    Boolean(srcStart && baselineEnd) && Date.parse(srcStart) > Date.parse(baselineEnd);

  const lines = [
    `# Měření SEO — ${today}`,
    "",
    `Zdroj: ${used}${sourceDays ? `, okno ${sourceDays} dní` : `, okno ${baseDays} dní`}`,
    baseline ? `Baseline: ${baseline.date} (${baseDays} dní)` : "Baseline se zakládá.",
    noOverlap
      ? `\n> ⚠️ **Property nemá historii.** Data začínají ${srcStart}, baseline končí ${baselineEnd}. DiD se nepočítá — srovnávat by znamenalo měřit rozdíl mezi dvěma různými property, ne efekt změny.`
      : "",
    "",
    `**Primární metrika jsou kliky za den** — nezávisí na pozici. CTR je uvedeno i s 95% intervalem.`,
    "",
    "| Kohorta | URL | Kliky/den | Imprese/den | CTR [95 % CI] | Pozice |",
    "|---|---:|---:|---:|---|---:|",
  ];

  const dayRate = (v, days) => (days > 0 ? v / days : 0);
  for (const [key, r] of Object.entries(results)) {
    const ci = r.ctrLow != null ? ` [${(r.ctrLow * 100).toFixed(3)}, ${(r.ctrHigh * 100).toFixed(3)}]` : "";
    lines.push(
      `| ${r.label} | ${r.measured}/${r.urls} | ${dayRate(r.clicks, nowDays).toFixed(2)} | ${dayRate(
        r.impressions,
        nowDays,
      ).toFixed(1)} | ${pct(r.ctr)}${ci} | ${r.position == null ? "—" : r.position.toFixed(2)} |`,
    );
  }

  // DiD + upozornění na sílu testu
  for (const exp of cfg.experiments ?? []) {
    if (exp.status === "unmeasurable") {
      lines.push("", `**${exp.id}** — neměřitelné: ${exp.reason ?? "chybí před-období"}`);
      continue;
    }
    if (exp.status === "observational") {
      lines.push(
        "",
        `**${exp.id}** — observační (${exp.eventName ?? "event"}). Sleduje se v GA4, baseline není potřeba.`,
      );
      continue;
    }
    if (!exp.treatment) continue;
    const t = results[exp.treatment];
    const c = results.control_pool;
    if (!t || !c) continue;

    const bt = baseline?.results?.[exp.treatment];
    const bc = baseline?.results?.control_pool;
    if (!bt || !bc) {
      lines.push("", `**${exp.id}** — baseline se zakládá, první běh nic neříká.`);
      continue;
    }
    if (noOverlap) {
      lines.push(
        "",
        `**${exp.id}** — nevyhodnoceno. Property nemá data před zásahem, není proti čemu srovnávat.`,
      );
      continue;
    }

    // DiD na poměrech za den (odolné vůči různě dlouhým oknům).
    const tRate = [dayRate(bt.clicks, baseDays), dayRate(t.clicks, nowDays)];
    const cRate = [dayRate(bc.clicks, baseDays), dayRate(c.clicks, nowDays)];
    const tDelta = cRate[0] > 0 ? (tRate[1] / tRate[0]) / (cRate[1] / cRate[0]) - 1 : null;

    const mde = mdeRelative(t.clicks, t.impressions);
    const weeksNeeded = mde ? Math.ceil(((mde / 0.2) ** 2) * (nowDays / 7)) : null;

    lines.push(
      "",
      `**${exp.id}**`,
      `- kliky/den: treatment ${tRate[0].toFixed(2)} → ${tRate[1].toFixed(2)}, kontrola ${cRate[0].toFixed(2)} → ${cRate[1].toFixed(2)}`,
      tDelta == null ? "- čistý efekt: nelze spočítat" : `- **čistý efekt (DiD): ${(tDelta * 100).toFixed(1)} %**`,
      `- minimální detekovatelný efekt při tomto objemu: ±${(mde * 100).toFixed(1)} % (rel.)`,
      weeksNeeded
        ? `- na rozlišení 20% změny je potřeba ≈ ${weeksNeeded} týdnů dat; dřívější čtení je šum`
        : "",
    );
  }

  const report = `${lines.filter((l) => l !== undefined).join("\n")}\n`;
  console.log(report);
  if (dry) return;

  fs.mkdirSync(OUT_DIR, { recursive: true });

  if (!baseline) {
    fs.writeFileSync(
      BASELINE,
      `${JSON.stringify({ date: today, windowDays: nowDays, controlPool, results }, null, 1)}\n`,
    );
    console.log(`Baseline založen: ${path.relative(ROOT, BASELINE)} (${today}, pool ${controlPool.length} URL)`);
  } else if ((cfg.baseline?.mode ?? "fixed") === "rolling") {
    // Rolling baseline: dokud neběží měřitelný experiment, baseline se posouvá
    // k dnešnímu dni. „Před" je tak vždycky čerstvý stav těsně před příští
    // změnou a žádná stará změna ho nezkresluje. (27. 12. 2026)
    const active = (cfg.experiments ?? []).some(
      (e) => !e.status && e.startedAt && Date.parse(e.startedAt) >= Date.parse(baseline.date),
    );
    if (!active) {
      fs.writeFileSync(
        BASELINE,
        `${JSON.stringify({ ...baseline, date: today, windowDays: nowDays, controlPool, results }, null, 1)}\n`,
      );
      console.log(`Baseline posunut na ${today} (${nowDays} dní, pool ${controlPool.length} URL).`);
    }
  }

  fs.writeFileSync(
    path.join(OUT_DIR, `${today}.json`),
    `${JSON.stringify({ date: today, windowDays: nowDays, results }, null, 1)}\n`,
  );

  const header = "date,cohort,urls,measured,clicks,impressions,ctr,position,window_days";
  const previous = fs.existsSync(HISTORY)
    ? fs
        .readFileSync(HISTORY, "utf8")
        .split("\n")
        .filter((l) => l.trim() !== "" && !l.startsWith(`${today},`) && l !== header)
    : [];
  const newRows = Object.entries(results).map(
    ([key, r]) =>
      `${today},${key},${r.urls},${r.measured},${r.clicks},${r.impressions},${r.ctr.toFixed(6)},${
        r.position == null ? "" : r.position.toFixed(2)
      },${nowDays}`,
  );
  fs.writeFileSync(HISTORY, `${[header, ...previous, ...newRows].join("\n")}\n`);
}

try {
  main();
} catch (e) {
  console.error("FAIL", e.message);
  process.exit(1);
}
