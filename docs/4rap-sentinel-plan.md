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

## Fáze 4 — pravidelné sběry (hotovo, frekvence dle zadání)

- **Releasy:** 2× týdně (Po + Pá 06:00 UTC) — `check-releases.yml`; per-artist tituly, paginace, výpadek = exit 2, ID/URL ve výstupu, issue s labelem `data`.
- **Interview:** 1× týdně (Ne 06:00 UTC) — nový `scripts/check-new-interviews.py` (YouTube Data API přes `YOUTUBE_API_KEY` — secret na GitHubu, kanály z existujících interview, kandidáti do issue).
- Watchdog = selhání jobu: výpadek zdroje skončí červeným runem, ne falešným „žádné novinky“.

## Fáze 5 — migrace a export (MVP hotov, plná migrace dál)

- **AI ze šablon:** `/api/ask` nejdřív konzultuje Sentinel (`src/lib/sentinel/answer.ts`) — faktické dotazy (počet skladeb, délka, datum, produkce, interpreti) odpovídají JEN schválené fakty s důkazy; neschválený fakt → odmítnutí se stavem („nebudu odpovídat odhadem“). Obecné dotazy dál LLM. Unit testy `answer.test.ts`.
- **Publikační pravidlo v API:** `approve` vyžaduje ≥1 `fact_evidence`, jinak 400.
- **Export:** `sentinel export` → `reports/sentinel-approved-export.json` (schválené fakty + důkazy).
- **Visibility gate:** `scripts/sentinel/visibility-gate.py` — povinný test před přepnutím: unikátní hodnota neprojde exportem/cache/indexem bez schválení; approve bez důkazu zamítnuto; approve s důkazem zveřejní; revoke stáhne. Prošel lokálně.
- **Zbývá:** historická data jako `legacy_pending`, web čte jen vydaný balíček, stažení se závislostmi (CDN/hledání/OG/sitemapa), plný přepínací test.

## Audit 21. 12. — stav oprav (roadmapa PR1–PR6)

- **PR1 zveřejnění a vyhledávání — hotovo:** search index vylučuje deprecated a neapproved claimy (kladná podmínka; test `scripts/search-index-public.test.ts`); indexační engine používá explicitní množiny stavů (dřív lexikografické `>=`/`<` → špatné součty); sitemap vylučuje deprecated + přidává /rozhovory a /casova-osa; EntityPage a listingy vylučují deprecated.
- **PR2 důkaz a verze — hotovo v API:** approve vyžaduje `supports`>0 a žádný `contradicts` (409); evidence se váže na verzi faktu (listEvidence/fact detail/answer/export).
- **PR5 otázky — hotovo:** rozpoznávač zahrnuje skladby (track), odmítnutí neodkazuje do /sentinelu ani netvrdí „ověřeno z 0 entit“; neznámý čas výroku už není `t=0`; homepage už neslibuje plošně „ověřené závěry“.
- **Data DONE — hotovo:** James Cole + Idea, 25. 4. 2025, 15 vazeb (5 chybělo jen ve směru album→track), zdroje Apple/Ty Nikdy/Anděl; E2E regrese v data-regressions.
- **PR3 — hotovo (`scripts/pr3-reconcile.py`):** 9 souběžných případů — Main interpreti doplněni (Robin Tent, Decky, Nobodylisten, Nik Tendo, PTK, Viktor Sheen, Kenny Rough), obousměrné vazby + pořadí dle tracklistu, data jen kde sedí rok; 4 cross-year ponechány jako flagy (`reports/pr3-reconciliation.json`). E2E regrese.
- **PR4 — hotovo:** VIBE založeno z ověřeného Supraphonline kreditu (album + 2 verze skladby, rap/produkce/hudba/text/mix, VS 0200-2); track detail přiznává chybějící produkci s odkazem na formulář; Tetris a Repertoár mají caveaty o nedoložených kreditech nahrávek.
- **ISRC fronta — hotovo:** `scripts/pr-isrc-apply.py` doplnil 104 ISRC (URL+název+délka), 44 konfliktů odmítnuto (`reports/pr-isrc-reconciliation.json`); odhalena a sloučena duplicita Rodinnej Typ (stejný ISRC).
- **PR6 — část hotová:** ego-síť jen přímé vazby + „Ukázka 8 z N“ (podobnost už se nemíchá); album má tracklist před sítí + řádek „Doložená produkce X z Y pozic“; profil má Kredity (Produkoval/Nahrál/Hostoval + top 5 produkovaných skladeb); časová osa má roční kotvy; homepage karta nelže o okamžitém přidání; prázdný kalendář se přizná. Zbývá: výběr ze scény s perzistencí, rodiště vs působiště na mapě, producenti v Cestě/Porovnat, rozlišení shod v hledání.
- **/api/errors:** rate limit per IP, scrub query stringů, retention 90 dní.
- **Otevřené (viz PR2–PR6):** oddělení legacy a Sentinel exportu do buildu, rozhovory mluvčí/čas k revizi, kredity VIBE/Repertoár/Tetris po nahrávkách, síť/osa UX. Fronty: `reports/4rap-kontrola-alb.csv` (471 alb), `reports/4rap-kandidati-isrc.csv` (148 ISRC).

## Aktuální redakční fronty (preflight)

| Fronta | Počet | Poznámka |
|---|---:|---|
| `CHECK_EDITION_COUNTS` | 156 | rozpor MDX vs. strukturovaná data — reedice/bonusy/chyba |
| `CHECK_SPEAKER_AND_TIME` | 638 | legacy claimy bez doloženého mluvčího — prioritní revize po poslechu |
| `CHECK_SHARED_EXTERNAL_ID` | 82 | sdílená deezerId/upc/isrc — Duplicate Hunter |
| `OUTSIDE_RELEASE_SCAN` | 117 | interpreti bez deezerId/mbid — pokrytí skeneru |
| `CLAIM_REVIEW` | 2 | citlivé deferred claimy — 404, rozhodnout soukromě |
| `4rap-kontrola-alb.csv` | 471 | signály k ověření (vazby/datum/Main) |
| `4rap-kandidati-isrc.csv` | 148 | kandidáti ISRC z vlastních Deezer dat |

## Nástroje

```bash
npm run preflight                  # triage bez zápisu (scripts/preflight.py)
npm run reconcile:album-headers    # dry-run hojení hlaviček; --apply zapisuje
npm run fix:album-backlinks        # dry-run zpětných vazeb; --apply zapisuje
npm run audit:albums               # kandidátská fronta rozporů alb
npm run test:e2e:prod              # build + produkční E2E
```
