# SEO CTR plán — top stránky (23. 12. 2026)

## Rozsah a princip

Cíl: zvýšit prokliky na stránkách, které už rankují, bez změny katalogu, indexace a faktů.

- **Neměníme** content entity, vazby, canonical, robots ani sitemap.
- **Měníme pouze rendering titulků** (title + OG title) přes `buildEntityTitle`.
- Každá další změna (FAQ, interní odkazy, schema) = samostatný experiment.

## Data, která máme

GA4, posledních 30 dní (zdroj: `docs/analyzy-2026-11/02-ga4-poslednich-30-dni.md`):

| Stránka | Zobrazení | Poznámka |
|---|---:|---|
| Krimi Dawgz | 276 | label |
| PTK | 177 | interpret |
| Plzeň | 90 | lokalita |
| Calin | 47 | interpret |
| Horrorcore | 19 | žánr |

GSC vzorek: `/raperi` = 9 336 zobrazení, 69 kliků, CTR 0,74 % (28 dní).

**Data:** Search Console API je sice povolené, ale service account je jen `siteUnverifiedUser` (403). Proto je pipeline postavená na ručním exportu z GSC:

`npm run seo:gsc` → načte `~/Downloads/4rap-fronta-SEO.xlsx` a vytvoří `reports/seo/gsc-pages.json`, `gsc-priority-a.csv` a `gsc-summary.md`.

Aktuálně: 1 000 URL, 1 210 kliků, 101 828 zobrazení, CTR 1,19 %; priority A 46 URL, 23 příležitostí, 16 chráněných.

## Hypotéza

Dosavadní titulky jsou holá jména (`PTK | 4rap.cz`, `Krimi Dawgz | 4rap.cz`). Uživatel v SERP nevidí, že jde o rappera/label/žánr. Doplnění query intentu zvýší CTR bez změny pozice.

## Změna (scoped)

Měníme **pouze Calin** (`artist_calin`), protože má tisíce zobrazení a CTR 0,17 %. Ostatní funkční stránky (PTK, Krimi Dawgz, Plzeň, Horrorcore) zůstávají beze změny.

- title: `Calin – rapper z Brna, alba, písničky a spolupráce`
- description: `Calin je brněnský rapper známý melodickým trapem a texty o lásce. Přehled alb, písniček a spoluprací na 4rap.cz.`

Override je v `src/lib/seo/entity-title.ts` a týká se jen `artist_calin`.

## Měření

- Baseline: 28 dokončených dní před nasazením, GSC page + query, device/country. Pro Calin: 23 834 zobrazení, CTR 0,193 %, pozice 8,44.
- Po nasazení: 28 dní po potvrzeném recrawlu (ne dřív).
- Metriky: impressions, clicks, CTR, průměrná pozice.
- Úspěch: CTR +0,2 pp nebo +20 % relativně při stabilní pozici a bez poklesu kliků.
- Revert: pokles relevantních kliků >10 % proti kontrolní skupině nebo zhoršení pozice >1 místo.
- Při vzorku <20 kliků prodloužit okno na 56 dní.

## Bezpečný rollout

1. Feature branch, testy, Vercel preview.
2. Nasadit pouze titulky; nemergovat catalog-freeze/SEO větev v tomtéž kroku.
3. Po 28 dnech vyhodnotit; při regresi vrátit `entity-title.ts` (jediný soubor). Ostatní stránky jsou kontrolní skupina a nemají se měnit.
4. Teprve pak další experiment: audit interního prolinkování (66 344 vazeb vs. HTML odkazy).

## Co je potřeba dořešit před měřením

- Povolit Search Console API v Google Cloud projektu service accountu, nebo dodat CSV export.
- Sloučit `catalog-freeze` a `seo-safe-pilot` v samostatných krocích (main je proti freeze větvi jen o 2 README commity).
- Branch protection nad manifestem, aby ho nešlo přepsat běžným commitem.
