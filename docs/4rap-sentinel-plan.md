# 4RAP Sentinel — plán integrity dat

Pracovní plán podle auditu `4rap-integrita-dat.md` (17. 12. 2026). Cíl: u libovolného údaje na webu vědět, odkud přišel, kdo a na základě čeho ho ověřil a kde všude se používá.

## Pravidla, která už platí

- **Jen ověřená data.** LLM nikdy netvoří fakt ani nedoplňuje mezery z paměti modelu. Žádný agent nemá oprávnění sám publikovat na produkční web.
- Publikaci provádí deterministický program: `public(f) = podporovaný predikát ∧ replay důkazu ∧ potvrzená identita ∧ pravidla prošla ∧ žádný otevřený konflikt ∧ lidské posouzení dle rizika ∧ nebylo odvoláno`.
- Veřejný repozitář nesmí obsahovat citlivé údaje ani jejich zamítací historii → **ověřovací fronty budou soukromé** (PostgreSQL, ne git).
- Odvozený údaj (počet skladeb, statistiky) kontrolovat přes vstupní verze faktů, ne vlastním důkazem. V MDX žádná natvrdo vypočítaná čísla.

## Fáze 0 — zadržení (dnes hotovo)

- **Albové hlavičky:** UPC/počet/délka/obal z odmítnutých importů (`tracks.rejected.json`) vymazány nebo nahrazeny schváleným tracklistem. Nově `scripts/reconcile-album-headers.py` — 109+10 alb, opravuje jen prokázanou kontaminaci; sporné hodnoty skrývá, nevymýšlí.
- **Sativa:** UPC Jaydese pryč, obal pryč, rozporné Discogs URL pryč, datum 11. 11. 2024, 12/34 podle Apple Music.
- **Zpětné vazby:** `scripts/fix-album-backlinks.py` doplnil 15 chybějících `belongsToAlbum`.
- **Claimy:** extraktor (`scripts/extract-claims.py`) už nepřipisuje výrok prvnímu hostovi. Bez diarizace nebo u role moderátora → `status: needs_review`, `saidBy` prázdný. Deferred/draft/needs_review claimy mají **404 na přímé URL**, nejsou v listingu ani metadatech (kladná podmínka `approved`).
- **SKIP_VALIDATION** je v produkčním buildu (Vercel/NODE_ENV=production) zakázané.
- **Automatizace:** `check-new-releases.py` porovnává tituly per-artist, stránkuje Deezer, výpadek zdroje = exit 2 (job selže, nelže o kompletnosti), výstup má ID/URL. Workflow zajišťuje label `data` a už nepolyká chyby. `ingest-events.yml` dostal `contents: write` pro PR.
- **Časová osa** zobrazuje všechny doložené interprety alba, ne jen prvního.
- **Preflight** (`npm run preflight`, `scripts/preflight.py`) je v repu. Stav po hojení: REJECTED_UPC 0, zpětné vazby 0, Discogs rozpor 0. Trvalé testy: `scripts/audited-albums.test.ts`.

## Fáze 1 — kontroly sestavení (hotovo, `content-integrity.yml`)

- `.github/workflows/content-integrity.yml` běží na každý push a PR: `npm run cache:build` (strict validace) + `npm test` blokují; preflight a triage fronty běží jako report.
- Validátor zpřísněn: `UNKNOWN_RELATION_KEY`, `DANGLING_RELATION` a nové `DUPLICATE_RELATION_TARGET` jsou chyby. Claim `approved` musí mít `saidBy` i `sourcedFrom` (`CLAIM_PUBLICATION_RULE`).
- Loader/resolver: rozbitá entita už nezmizí tiše — `listAllEntitiesStrict()` vrací chyby a build/validace selže (exit 2).
- Redakční fronty generuje `scripts/triage-queues.py` → `reports/review-queues.md` (edice, sdílená ID, claimy bez mluvčího).

## Fáze 2 — evidence důkazů a verzí faktů (pilot hotov)

- Privátní schéma `sentinel` běží na existujícím Supabase projektu (bez Supabase Pro) s dedikovanou rolí `sentinel_app` (least privilege, vlastní heslo v `.env.local`).
- `scripts/sentinel/schema.sql` (source_registry, source_snapshot, observation, identity, fact_version, fact_evidence, decision, review_case, run) + `cli.py` (`seed`/`status`/`approve`/`revoke`).
- Pilot nasazen: 10 faktů o Sativě, Tetrisu a Strapově EP — každý se snapshotem zdroje (hash + privátní kopie), observationem a evidencí; stav `pending_validation`, schvaluje se `sentinel approve <fact_id>`.
- Rozhovory: 5 pilotních interview → 58 claimů jako `needs_review` s `media_ref` (video ID + čas výroku) a přiznanou transformací `speaker_unverified_legacy`; kreditní fakt Tetrisu taky `needs_review`.
- Otevřené case: `case_tetris_production_credit` + 5× `case_speaker_review_*`.
- Další krok: napojit fronty na dashboard (fáze 3).

## Fáze 3 — Data Integrity Center (MVP hotov)

- Privátní routy `/sentinel` v rap repu (neveřejné, noindex, žádné odkazy z webu): login s operátorským tokenem (`SENTINEL_ADMIN_TOKEN`, httpOnly cookie, constant-time porovnání), dashboard s počty/statusy/frontami, detail faktu s důkazy (zdroj, výňatek, hash, transformace, odkaz na čas videa) a historií rozhodnutí.
- Rozhodování přes `/api/sentinel/decide`: approve/reject/revoke/request_evidence + důvod; decision je nevratná historie a status se mění jen podle ní. Bez auth → 307 na login.
- Hromadné schválení neexistuje — jedno rozhodnutí na fakt. Citlivé fronty (`human_review`) se sem seedem nedostávají.
- Env na Vercelu: `SENTINEL_DATABASE_URL`, `SENTINEL_ADMIN_TOKEN` (Production). E2E gate: `e2e/sentinel.spec.ts` jen s `E2E_SENTINEL=1` (privátní DB není z CI dosažitelná).

## Fáze 4 — pravidelné sběry (3–5 dnů)

Release Scout (Pá/Po, překryv 45 dní), Interview Scout (denně), Source Scout (týdně), Graph/Consistency/Duplicate Auditors, Sensitive Data Monitor, System Monitor (každých 5 minut — dohlíží i na samotné agenty). Pravidla odolnosti: idempotentní dávky, Retry-After, kurzor až po trvalém zápisu, notifikace s potvrzením doručení, veřejný report jen souhrny.

## Fáze 5 — migrace a export (1–2 týdny vývoje + ruční revize)

- Historie = `legacy_pending`, stávající `verified` se automaticky nepřebírá.
- Povinný test před přepnutím: unikátní testovací hodnota nesmí projít nikde (HTML, RSC, cache, URL, index, AI, graf, API, OG, sitemapa) bez schválení; schválení bez důkazu a změna po schválení = zamítnutí; odvolání musí fungovat i po obnově starší verze.
- AI: model vybírá povolená ID faktů, odpověď se skládá ze schválených dat a šablon, každá věta má důkaz. Do dokončení šablon vypnout volné generování faktických odpovědí.
- Web čte jen vydaný balíček (i tracklisty), ne soubory z content/.
- Cíl: raději 5 000 ověřených údajů než 50 000 neověřených. Pokrytí katalogu a důvěryhodnost měřit zvlášť.

## Otevřené fronty (aktuální čísla)

| Fronta | Počet | Poznámka |
|---|---:|---|
| `CHECK_EDITION_COUNTS` | 156 | rozpor MDX vs. strukturovaná data — reedice/bonusy/chyba |
| `CHECK_SPEAKER_AND_TIME` | 638 | legacy claimy bez doloženého mluvčího — prioritní revize po poslechu |
| `CHECK_SHARED_EXTERNAL_ID` | 82 | sdílená deezerId/upc/isrc — Duplicate Hunter |
| `OUTSIDE_RELEASE_SCAN` | 117 | interpreti bez deezerId/mbid — pokrytí skeneru |
| `CLAIM_REVIEW` | 2 | citlivé deferred claimy — už 404, rozhodnout soukromě |

## Nástroje

```bash
npm run preflight                  # triage bez zápisu (scripts/preflight.py)
npm run reconcile:album-headers    # dry-run hojení hlaviček; --apply zapisuje
npm run fix:album-backlinks        # dry-run zpětných vazeb; --apply zapisuje
npm run audit:albums               # kandidátská fronta rozporů alb
npm run test:e2e:prod              # build + produkční E2E
```
