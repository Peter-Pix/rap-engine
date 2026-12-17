# E2E a adversarial testy

## Spuštění

```bash
# Rychlé — Next dev server na 3114
npm run test:e2e

# Production — nejdřív kompletní build, potom Next production server
npm run test:e2e:prod

# Proti už běžícímu production serveru
E2E_BASE_URL=http://127.0.0.1:3115 npx playwright test --workers=2
```

## Principy

- **Desktop i mobil** jsou výchozí projekty. Široký crawl běží jen jednou; viewport-specifické interakce mají vlastní testy.
- `fixtures.ts` izoluje každý test pod jinou testovací IP. Paralelizace tak nemění výsledky kvůli globálnímu rate-limitu.
- `rate-limit.spec.ts` dělá pravý opak: schválně překročí HTML i API limit a ověří 429, `Retry-After` a RSC bypass.
- **Žádné produkční side-effecty.** Formuláře a AI stream jsou mockované přes Playwright `route`. Testy neodesílají e-maily a živý LLM není podmínkou zeleného buildu.
- Cesta a listingy mají řízené zpožděné odpovědi, aby pozdní response nemohla přepsat novější vstup.
- Crawl kontroluje HTTP stavy, H1, prázdné shelly, runtime/console errory a interní odkazy. SEO testy rozlišují chybějící `meta robots` od explicitního `noindex`.

## Datové audity

```bash
npm run preflight                  # triage bez zápisu — UPC z odmítnutých importů, edice, claimy, backlinky
npm run reconcile:album-headers    # dry-run hojení albových hlaviček; --apply zapisuje
npm run fix:album-backlinks        # dry-run zpětných vazeb; --apply zapisuje
npm run audit:albums
python3 scripts/dedup-exact-album-tracks.py          # dry-run
python3 scripts/dedup-exact-album-tracks.py --apply  # recoverable merge do .backups
```

`reports/album-consistency.json` je **kandidátská fronta**, ne automatický rozsudek. U nesouhlasícího počtu skladeb se musí rozhodnout podle konkrétní edice a zdroje. Deduplikace povolí jen stejný normalizovaný název, stejné primární interprety a žádný konflikt v délce, ISRC nebo plném datu vydání. Hojení hlaviček opravuje jen hodnoty, které prokazatelně přišly z `tracks.rejected.json`; bez schváleného zdroje sporné číslo skryje.
