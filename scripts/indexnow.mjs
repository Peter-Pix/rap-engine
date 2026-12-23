#!/usr/bin/env node
/**
 * IndexNow — rychlé oznámení změn Bing a Seznamu.
 *
 * Proč: bez IndexNow se Bing (a s ním DuckDuckGo) i Seznam o nové nebo
 * změněné stránce dozví až dalším crawlem. Tohle je jeden POST a indexují
 * během hodin.
 *
 *   npm run seo:indexnow                # pošle URL ze sitemapy
 *   npm run seo:indexnow -- --dry       # jen vypíše, co by poslal
 *   npm run seo:indexnow -- /raperi/calin /lokality/brno
 *
 * Klíč je v `public/<key>.txt` (servírovaný jako /<key>.txt) a v
 * `scripts/indexnow-key.txt`. Bez veřejně dostupného souboru Bing požadavek
 * odmítne — proto se před odesláním kontroluje.
 */
import fs from "node:fs";
import path from "node:path";

const BASE = "https://4rap.cz";
const HOST = "4rap.cz";
const KEY = fs.readFileSync(path.join(process.cwd(), "scripts/indexnow-key.txt"), "utf8").trim();
const dry = process.argv.includes("--dry");
const explicit = process.argv.slice(2).filter((a) => a.startsWith("/"));

async function urlsFromSitemap() {
  const res = await fetch(`${BASE}/sitemap.xml`);
  const xml = await res.text();
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
}

async function main() {
  // 1) Klíč musí být veřejně dostupný, jinak to Bing odmítne.
  const keyRes = await fetch(`${BASE}/${KEY}.txt`);
  const served = (await keyRes.text()).trim();
  if (!keyRes.ok || served !== KEY) {
    console.error(`Klíč není dostupný na ${BASE}/${KEY}.txt (status ${keyRes.status}).`);
    process.exit(1);
  }

  const urls = explicit.length > 0 ? explicit.map((p) => `${BASE}${p}`) : await urlsFromSitemap();
  if (urls.length === 0) {
    console.error("Žádné URL k odeslání.");
    process.exit(1);
  }
  // IndexNow má limit 10 000 URL na požadavek.
  const batch = urls.slice(0, 10_000);

  console.log(`IndexNow: ${batch.length} URL → api.indexnow.org`);
  if (dry) {
    console.log(batch.slice(0, 10).join("\n") + (batch.length > 10 ? `\n… a ${batch.length - 10} dalších` : ""));
    return;
  }

  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: HOST,
      key: KEY,
      keyLocation: `${BASE}/${KEY}.txt`,
      urlList: batch,
    }),
  });

  // 200/202 = přijato. 422 = neplatné URL, 403 = klíč nesedí.
  console.log(`Odpověď: ${res.status} ${res.statusText}`);
  if (!res.ok) {
    console.error((await res.text()).slice(0, 400));
    process.exit(1);
  }
}

main().catch((e) => {
  console.error("FAIL", e.message);
  process.exit(1);
});
