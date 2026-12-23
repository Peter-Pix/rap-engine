# Audit stavu projektu — 4rap.cz (rap-knowledge-graph)

> **Datum:** 2026-11-27 · **Větev:** `main` (ahead 20 vůči `origin/main`) · **Live:** https://4rap.cz (Vercel)
> **Stack:** Next.js 16 + React 19 + Tailwind 4 + MDX · **Repo:** `Peter-Pix/rap-engine`
> **Metoda:** git log/status, `npm run cache:validate`, `npm test`, typecheck, lint, build, čtení cache JSON a PLÁN/ROADMAP dokumentů.

---

## TL;DR

Projekt je **funkční, ale neúplně dokončený** a **~5,5 týdne nečinný** (poslední commit 19. 10. 2026). Zelená je validace obsahu (0 chyb) i unit testy (118/118). Červená je **lint** (1 chyba kvůli `.venv`) a **build gate** (nestihl jsem ověřit — build se nedokončí do 10 minut). Největší strukturální změna oproti dokumentaci: z **1 701 entit narostlo na 8 366**, z toho **7 151 tracků**, z nichž většina jsou tenké stuby. Dokumentace (README/ROADMAP/planner state) je výrazně **zastaralá**. V working tree je **rozpracovaná, necommitnutá práce** na YouTube transkripci (whisper) a ověřování kanálů.

---

## 1. Git — aktivita a stav repa

| Položka | Stav |
|---|---|
| Celkem commitů | 561 |
| Rozsah | 2026-06-11 → **2026-10-19** |
| Poslední commit | 19. 10. 2026 17:33 — `yt-batch-search.py` |
| Lokální `main` | **ahead 20** (0 behind) vůči `origin/main` — 20 commitů nebylo nikdy pushnuto |
| Working tree | **špinavý** (2 modifikované skripty + ~15 untracked souborů) |
| Větve | `main`, `13-7-26-backup` (README ji označuje za „live“), `mobile-fix-staging-20-6-2026`, + 6 remote větví |

Aktivita je silně nárazová: velký zápřah **červen–červenec 2026** (zakládání projektu, ~280 commitů), pak pauza, a pak **10.–19. října 2026** (77+65+31+24+9+10 commitů — fáze 3, obohacení dat). Od 19. října do dneška nic.

**Pravidlo z `PLAN-FAZE-3.md`:** *„POUZE LOKÁLNĚ — žádný push/deploy“* (Peterův pokyn 16. 10. 2026). To vysvětluje 20 nepushnutých commitů — je to záměr, ne nepořádek, ale znamená to, že Vercel live běží na starší verzi (`13-7-26-backup`), nikoli na téhle lokální práci.

---

## 2. Data — co reálně je vs. co tvrdí dokumentace

Tohle je největší rozpor. Všechny tři zdroje dokumentace (README, ROADMAP, `planner/state.md`) shodně tvrdí **1 701 entit / 427 tracků**. Skutečný stav v cache (`.content-cache/entities.json`, 8 366 entit) a na disku (`content/entities/`, ~8 368 MDX) je úplně jiný:

| Typ entity | README tvrdí | Cache (realita) |
|---|--:|--:|
| `track` | 427 | **7 151** |
| `album` | 604 | 602 |
| `artist` | 282 | 278 |
| `genre` | 125 | 116 |
| `label` | 94 | 93 |
| `location` | 42 | 47 |
| `style` | 24 | 24 |
| `article` | 17 | 17 |
| `producer` | 16 | 22 |
| `collective` | 8 | 9 |
| `scene` | 5 | 5 |
| `theme` | 35 | **0** |
| `mood` | 22 | **0** |
| **Celkem** | **1 701** | **8 366** |

Dvě věci se staly od srpnového auditu: (1) **masivní import tracků** (z rap-monitor, viz `rapmonitor-all-songs.json`), který nafoukl počet z ~427 na 7 151; (2) **taxonomická fúze** — typy `theme` a `mood` zmizely (sloučeny do `genre`), počet typů klesl ze 13 na 11. Svědčí o tom i `.trash-taxonomy-merge-20261012/`.

### Kvalita obsahu (z `indexation-state.json`)

```
total:        8 366
authoritative:  402   ← jen tyhle projdou sitemap (seoScore ≥ práh)
indexable:    7 286
candidate:      578
noindex:        402
draft:          100
avgScore:        40   ← průměrný SEO score
```

Jen **402 entit je „autoritativních“**. Zbytek tracků je z velké části **tenký stub obsah**. `PLAN-TRACK-CONTENT.md` (14. 10.) kvantifikoval: z 7 151 tracků bylo **4 704 stubů** (MDX < 200 znaků → noindex), **506 s „AI slopem“** (fabulace „pravděpodobně/zřejmě“) a 1 941 OK. Cíl plánu byl „avgScore 30 → 45+, indexable +3 000“ — reálných 40 ukazuje, že se na tom pracovalo, ale **není to dokončené** (avgScore 40, ne 45+).

### Graf

`graph.json` je pole hran `{from, relation, to}` s **~34 794 hranami**. Validátor nahlásil 30 dangling relations (odkazy na neexistující tracky).

---

## 3. Technický stav — co jsem skutečně spustil

| Kontrola | Výsledek | Detail |
|---|---|---|
| `npm run cache:validate` | ✅ exit 0 | 32 warningů (30× dangling relation, 1× prázdný description `album_mumie-deluxe`, 1× unknown relation key `"produced"` u `artist_dj-wich`). Šest chyb z Fáze A (rozbité stuby `artist_filip-konvalinka`, `artist_if`) je **opraveno**. |
| `npm test` | ✅ 118/118 | 19 suites, 0 fail. (ROADMAP tvrdil „žádný test script“ — to už neplatí, testy byly přidány.) |
| `npm run typecheck:scripts` | ✅ exit 0 | `tsc -p tsconfig.scripts.json` čisté. |
| `npm run lint` | ❌ exit 1 | 1 error + 412 warnings. **Chyba je v `.venv/lib/python3.14/site-packages/torch/.../code.js`** — ESLint skenuje Python venv, protože není v `eslint.config.mjs` ignores. Warnings jsou skoro všechny `no-explicit-any` (záměrně downgradované na warn). |
| `npm run build` | ⚠️ timeout 10 min | Krok `cache:build` proběhl, ale `next build` (SSG 8 366 stránek, `cpus: 2`) se do 10 min nedokončil. **Build gate (ROADMAP A8) zůstává neověřený.** |

### Poznámka k buildu

`next.config.ts` má `staticPageGenerationTimeout: 180` a `experimental.cpus: 2` s komentářem, že na 8GB MacBook Air padá 7 paralelních workerů na OOM (stránka Yzomandias má 271 tracků). S 8 366 entitami je statická generace reálně **desítky minut až přes hodinu** a riskuje OOM. To je reálný blocker pro nasazení, ne jen pomalost.

### Lint — kořenová příčina

`.venv` (1,1 GB, PyTorch + whisper, z transkripční pipeline) leží v kořeni projektu a **není v `.gitignore`**. Proto ho ESLint prochází a proto lint padá. Fix je triviální: přidat `.venv/` do `.gitignore` (a do `eslint.config.mjs` ignores).

---

## 4. Plány a roadmapa — co je hotové vs. otevřené

**ROADMAP.md** (28. 8. 2026, Fáze A–E) — odškrtané vs. otevřené:

- **Fáze A** (zelený build gate): A1–A7 ✅, **A8 (`npm run build` exit 0) ❌ — neověřeno** (viz výše).
- **Fáze B** (testy/lint): B3, B4 ✅, ale **B1, B2, B5 ❌** — přitom `package.json` už `test`/`lint` scripty *má* (roadmapa je tu prostě zastaralá).
- **Fáze C** (obsah): C1–C4 ✅, **C5 (nová lokalita) ❌**.
- **Fáze D** (marketing): D1, D2 ✅, **D3–D5 (sitemap, JSON-LD, `/hledat`) ❌**.
- **Fáze E** (dokumentace): **E1–E3 ❌** — a je to akutní, protože README tvrdí zastaralá čísla (bod 2).

**PLAN-FAZE-3.md** (16. 10.) — fáze 3.0 (konzistence) je dle git logu **hotová** (commity `bf08cfe46`, `e02716355`, `f36d749e6`, `f8b089a35` …): vyčištěny dangling `aiEstimates`, synchronizace artist↔album, group alba → collective. Fáze 3.1–3.4 (artist gaps, MBID, verifikace, SEO) je **částečně** hotová — git ukazuje Discogs backfill (139 discogsId), Wikipedia bio backfill (birthDate/realName/city), YouTube kanály pro ~117+ umělců.

---

## 5. Rozpracovaná (necommitnutá) práce — kde autor skončil

Working tree + `.tmp/` prozrazují, na čem se naposledy dělalo — je to **fáze 3.2: YouTube → transkripty a ověřování kanálů**, přerušené uprostřed:

- **Modifikované** (necommitnuté): `scripts/extract-youtube-facts.py` (237 řádků), `scripts/youtube-find-channels.py` (368 řádků).
- **Nové, necommitnuté skripty:** `scripts/transcribe-interview.py` (whisper.cpp transkripce, „lekce z banu 16. 10. 2026“ — YouTube blokuje auto-titulky, stahuje se audio), `scripts/youtube-oauth-setup.py` (OAuth refresh token), `scripts/revalidate-channels.py` (přísná revalidace kanálů).
- **`.tmp/` artefakty:** `whisper-base/`, `whisper-models/`, `yt-audio/`, `yt-subs/` + logy (`oauth-setup.log`, `channels-backfill.log`, `whisper-install.log`, `whisper-test.log`).
- **Scratch soubory v kořeni (untracked):** `probe.mjs`, `shot.mjs`, `shot2.mjs`, `shot3.mjs`, `ga-probe.mjs`, `ga-probe2.mjs`, `ga-probe3.mjs`.

Celé to je logicky jeden kus práce: dostat z YouTube interview/kanály do dat bez rizika banu. Je to **rozpracované a necommitnuté** — dobré místo, kde navázat.

---

## 6. Rizika a doporučené kroky

Seřazeno podle priority:

1. **Opravit lint** (5 min) — přidat `.venv/` do `.gitignore` a do `eslint.config.mjs` ignores. Odblokuje `npm run lint`.
2. **Ověřit build gate** — `npm run build` na lokálním macOS (ne v sandboxu) a zjistit, jestli projde a jak dlouho trvá. Pravděpodobně je potřeba řešit dobu/OOM statické generace 8 366 stránek (zvážit `generateStaticParams` limit, inkrementální build, nebo vyřadit noindex stuby z SSG).
3. **Aktualizovat dokumentaci** (README/ROADMAP/`planner/state.md`) — čísla 1 701 → 8 366 entit, 427 → 7 151 tracků, smazat `theme`/`mood`, doplnit že testy a lint existují. To je ROADMAP Fáze E, zatím nedotčená.
4. **Rozhodnout o 30 dangling relations** z validace (odkazy na neexistující tracky) + `artist_dj-wich` unknown key `"produced"` + prázdný description `album_mumie-deluxe`.
5. **Dokončit track-content** — pokračovat v PLAN-TRACK-CONTENT: nahradit zbylé stuby faktovým MDX a vyčistit AI slop. Cíl avgScore 45+ zatím není splněn (je 40).
6. **Dokončit a commitnout rozpracovanou YouTube/whisper práci** (bod 5), nebo ji vědomě zahodit.
7. **Úklid disku** — 12× `.trash-*` + `.backups/` + `content/*.backup-*` (gitignorované, ale zabírají místo); `.venv` 1,1 GB; scratch `probe/shot/ga-probe` soubory v kořeni.
8. **Push/deploy rozhodnutí** — 20 nepublkovaných commitů + pravidlo „pouze lokálně“. Vědomě se rozhodnout, jestli/zda je čas nasadit.

---

## 7. Vedlejší efekt mé analýzy (transparentnost)

Během auditu jsem v sandboxu provedl `npm install` (kvůli spuštění kontrol). Poté jsem:

- **obnovil `package-lock.json`** (npm ho přepsal linuxovými variantami `sharp` — vrátil jsem původní verzi z HEAD);
- **smazal `node_modules/` a `.next/`**, které jsem vytvořil (linuxové binárky by vadily macOS buildu);
- v `.git/` zůstal prázdný `index.lock` (0 B), který sandbox nemohl smazat. Pokud by git hlásil `index.lock exists`, stačí `rm .git/index.lock`.

Nic z toho nezměnilo trackované soubory projektu.
