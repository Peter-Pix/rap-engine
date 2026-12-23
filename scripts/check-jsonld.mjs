#!/usr/bin/env node
/**
 * Kontrola strukturovaných dat proti baseline.
 *
 * Proč: JSON-LD se snadno „opraví" tak, že se tiše změní i to, co bylo správně.
 * Tenhle skript stáhne stejné stránky jako před zásahem a vypíše, které klíče
 * se změnily. Slouží jako pojistka, ne jako test.
 *
 *   node scripts/check-jsonld.mjs            # srovná s reports/seo/jsonld-baseline.json
 *   node scripts/check-jsonld.mjs --record   # uloží nový baseline
 */
import fs from "node:fs";
import path from "node:path";

const BASE = "https://4rap.cz";
const FILE = path.join(process.cwd(), "reports/seo/jsonld-baseline.json");
const URLS = [
  "/raperi/calin",
  "/raperi/nik-tendo",
  "/raperi/psh",
  "/alba/karakoram-dlc",
  "/skladby/calin-pistacie",
  "/labely/milion-plus",
];
const record = process.argv.includes("--record");

async function fetchLd(route) {
  const res = await fetch(`${BASE}${route}`, { headers: { "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" } });
  const html = await res.text();
  const blocks = [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)]
    .map((m) => m[1].trim())
    .filter((b) => b.startsWith("{"));
  const out = [];
  for (const b of blocks) {
    try { out.push(JSON.parse(b)); } catch { /* escaped kopie v RSC payloadu */ }
  }
  return out;
}

function summarize(blocks) {
  const map = {};
  for (const b of blocks) {
    const t = b["@type"] ?? "?";
    map[t] = {
      keys: Object.keys(b).sort(),
      type: t,
      description: b.description,
      member: b.member,
      birthDate: b.birthDate,
      homeLocation: b.homeLocation,
      foundingLocation: b.foundingLocation,
      sameAs: b.sameAs,
      recordLabel: b.recordLabel,
      id: b["@id"],
    };
  }
  return map;
}

const current = {};
for (const route of URLS) current[route] = summarize(await fetchLd(route));

if (record || !fs.existsSync(FILE)) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, `${JSON.stringify(current, null, 1)}\n`);
  console.log(`baseline uložen → ${FILE}`);
  process.exit(0);
}

const baseline = JSON.parse(fs.readFileSync(FILE, "utf8"));
let changed = 0;
for (const route of URLS) {
  const before = baseline[route] ?? {};
  const after = current[route] ?? {};
  const types = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const t of types) {
    const b = before[t];
    const a = after[t];
    if (!b || !a) {
      console.log(`${route} :: ${t} ${b ? "ZMIZEL" : "PŘIDÁN"}`);
      changed += 1;
      continue;
    }
    for (const key of new Set([...b.keys, ...a.keys])) {
      const bv = JSON.stringify(b[key]);
      const av = JSON.stringify(a[key]);
      if (bv !== av) {
        console.log(`${route} :: ${t}.${key}\n   před: ${String(bv).slice(0, 120)}\n   po:   ${String(av).slice(0, 120)}`);
        changed += 1;
      }
    }
  }
}
console.log(changed === 0 ? "Bez změny proti baseline." : `Změn: ${changed}`);
