#!/usr/bin/env node
/**
 * E2E smoke test — zkontroluje HTTP stav vzorku URL napříč všemi typy entit.
 *
 * Usage: node scripts/e2e-smoke-test.mjs <base-url> [--sample N]
 *
 * Zkontroluje:
 *  - všechny typy entit (artist/album/track/label/location/genre/style/
 *    collective/producer/article/scene) — top entit podle vazeb + náhodný vzorek
 *  - klíčové stránky (/, /mapa, /sceny, /cesta, /porovnat, /hledat, /casova-osa, /akce)
 *  - API routy (/api/search-index, /api/listing, /api/cesta)
 *
 * Vypíše počet OK / 404 / 5xx / síťové chyby.
 */

import fs from "node:fs";
import path from "node:path";

const base = (process.argv[2] || "").replace(/\/$/, "");
const sampleN = Number(process.argv[process.argv.indexOf("--sample") + 1] ?? 60);

if (!base) {
  console.error("usage: node scripts/e2e-smoke-test.mjs <base-url> [--sample N]");
  process.exit(2);
}

const entities = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), ".content-cache", "entities.json"), "utf-8"),
);
const graph = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), ".content-cache", "graph.json"), "utf-8"),
);
const routes = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), ".content-cache", "routes.json"), "utf-8"),
);

const TYPE_ROUTE = {
  artist: "/raperi", album: "/alba", track: "/skladby", label: "/labely",
  location: "/lokality", genre: "/zanry", style: "/styly",
  collective: "/kolektivy", producer: "/producenti", article: "/clanky",
  scene: "/sceny",
};

// degree per entity
const degree = {};
for (const e of graph) {
  degree[e.from] = (degree[e.from] ?? 0) + 1;
  degree[e.to] = (degree[e.to] ?? 0) + 1;
}

function pick(type, n) {
  const list = Object.values(entities)
    .filter((e) => e.type === type)
    .sort((a, b) => (degree[b.id] ?? 0) - (degree[a.id] ?? 0));
  return list.slice(0, n);
}

async function check(url) {
  try {
    const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(20000) });
    return { url, status: res.status };
  } catch {
    return { url, status: 0 }; // síťová chyba
  }
}

const urls = [];

// klíčové stránky
urls.push("/", "/mapa", "/sceny", "/cesta", "/porovnat", "/hledat", "/casova-osa", "/akce", "/sitemap.xml");

// top entity per type (3) + random sample
for (const [type, route] of Object.entries(TYPE_ROUTE)) {
  const list = pick(type, 3);
  for (const e of list) urls.push(`${route}/${e.slug}`);
}

// random sample across all types
const allIds = Object.keys(entities);
for (let i = 0; i < sampleN; i++) {
  const id = allIds[Math.floor(Math.random() * allIds.length)];
  const e = entities[id];
  const route = TYPE_ROUTE[e.type];
  if (route) urls.push(`${route}/${e.slug}`);
}

// API routy
urls.push("/api/search-index", "/api/listing?type=artist&limit=5", "/api/cesta?from=artist_ptk&to=artist_calin");

// dedupe
const unique = [...new Set(urls)];

console.log(`E2E smoke test → ${base} (${unique.length} URL)\n`);

const results = { ok: 0, notFound: 0, serverError: 0, net: 0 };
const failures = [];

// sekvenčně, ať nespamujeme
for (const u of unique) {
  const { status } = await check(`${base}${u}`);
  if (status === 200) results.ok++;
  else if (status === 404) { results.notFound++; failures.push(`${u} → 404`); }
  else if (status >= 500) { results.serverError++; failures.push(`${u} → ${status}`); }
  else if (status === 0) { results.net++; failures.push(`${u} → SÍŤOVÁ CHYBA`); }
  else { failures.push(`${u} → ${status}`); }
}

console.log(`✅ 200 OK:      ${results.ok}`);
console.log(`❌ 404:         ${results.notFound}`);
console.log(`❌ 5xx:         ${results.serverError}`);
console.log(`⚠️  síťová chyba: ${results.net}`);
if (failures.length) {
  console.log("\nFailures:");
  for (const f of failures) console.log("  " + f);
}
console.log("\n" + (failures.length === 0 ? "PASS ✅" : "FAIL ❌"));
process.exit(failures.length === 0 ? 0 : 1);
