# Návrh vylepšení — 4rap.cz (rap-knowledge-graph)

> **Datum:** 2026-11-27 · **Navazuje na:** `AUDIT-STAVU-2026-11-27.md`
> **Stav po opravách:** validace 0 chyb / 0 varování (8 368 entit), testy 118/118, lint 0 chyb, typecheck OK.
> **Co zbývá ověřit:** `npm run build` (v sandboxu se nedokončil do 10 min).

Návrh je seřazený podle **dopadu × náročnosti**. Nahoře jsou věci, které odblokují nebo zhodnotí nejvíc za nejmíň práce; dole větší projekty.

| # | Vylepšení | Dopad | Náročnost |
|---|---|---|---|
| 0 | Commitnout dnešní opravy + rozhodnout o nepushnutých commitech | 🔴 vysoký | ~15 min |
| 1 | CI (GitHub Actions): typecheck + validate + test + lint | 🔴 vysoký | ~1 h |
| 2 | Zrychlit build — neprerenderovat noindex stuby | 🔴 vysoký | ~půl dne |
| 3 | Dořešit prázdné routy a navigaci (`/akce`, `/temata`, `/nalady`) | 🟠 střední | ~1–2 h |
| 4 | Přesunout hardcoded API klíč z kódu do env | 🔴 vysoký (bezpečnost) | ~20 min |
| 5 | SEO: rozvolnit/doladit indexační thresholdy + doplnit signály | 🔴 vysoký | ~půl dne |
| 6 | Dostavět kvalitu tracků (fakta místo stubů) | 🟠 střední | průběžně |
| 7 | Zmenšit search payload (2,8 MB → klient) | 🟠 střední | ~půl dne |
| 8 | Dokumentace do souladu (README/ROADMAP/čísla) | 🟠 střední | ~1 h |
| 9 | Uklidit `scripts/` (212 skriptů) + přidat `CLAUDE.md` | 🟡 nižší | ~2 h |
| 10 | Rozdělit největší soubory, doladit UX | 🟡 nižší | průběžně |

---

## 0 — Dokončit a uzavřít (udělat hned)

V pracovním stromu leží **8 opravených souborů** (schema, .gitignore, eslint, 4× relations, 1× meta) a vedle toho **rozpracovaná YouTube/whisper práce**. Zároveň je lokální `main` **20 commitů před `origin`**. Dokud se to neuzavře, roste dluh a hrozí, že se opravy ztratí nebo že se necommitnutá práce smíchá s novou.

Doporučení: commitnout opravy samostatně (`fix(content): youtube schema + data konzistence`), rozhodnout, zda whisper pipeline dokončit nebo odložit do větve, a vědomě se rozhodnout o nasazení (pravidlo „pouze lokálně“ platí dál, ale je dobré mít milník).

## 1 — Zavést CI

Projekt **nemá žádné CI** (`.github/workflows` neexistuje), přičemž gate skripty už v `package.json` jsou. To znamená, že build/validace/testy běží jen ručně a build gate nebyl ověřen od srpna.

Doporučení: workflow na push/PR s `typecheck:scripts` → `cache:validate` → `test` → `lint` → `build`. Zelený build gate je i podmínka pro sebevědomý deploy. Pozor: `cache:build` je součástí `build`, takže CI poběží celý pipeline — to je správně, ale je potřeba vyřešit bod 2, aby to nebylo 40 minut.

## 2 — Zrychlit build (největší technický problém)

`generateStaticParams` vrací **všechny** entity daného typu (přes `getRouteParamsForType`), takže se staticky generuje **8 366 stránek** — včetně ~3 400 tracků, které jsou v indexaci NOINDEX (tenké stuby). K tomu `next.config.ts` drží `experimental.cpus: 2` kvůli OOM na 8GB stroji. Výsledek: build přes 10 minut a riziko pádu.

Doporučení (od nejmenší invaze):
- Prerenderovat jen entity ve stavu **AUTHORITATIVE + INDEXABLE**, u zbytku nechat `dynamicParams = true` (on-demand / ISR na Vercelu). Noindex stuby tak zůstanou dostupné (přes vyhledávání a graf), ale nebudou blokovat build.
- Zvážit `export const revalidate` u track stránek místo plného SSG.
- Až bude build rychlý, vrátit `cpus` na rozumnou hodnotu (nebo nastavit podle CI runneru).

Tohle je také předpoklad pro bod 1 — bez rychlého buildu nemá smysl ho dávat do CI.

## 3 — Prázdné routy a navigace

Po taxonomické fúzi zmizely typy **`theme`, `mood` i `event`** (0 entit), ale v aplikaci zůstaly routy `/temata`, `/nalady`, `/akce`. Navíc **`/akce` je odkazovaná v hlavní navigaci** (`Header.tsx`), takže uživatel klikne na „Akce“ a dostane prázdný seznam. Reálné akce přitom existují jinde — `UpcomingEventsForArtist` je tahá z externího 44rap API, ne ze znalostního grafu.

Doporučení: rozhodnout, co s tématy/náladami (obnovit entity, nebo routy a odkazy odstranit), a `/akce` buď napojit na reálná data (44rap), nebo z navigace vyřadit. Prázdná stránka v hlavním menu je horší než žádná.

## 4 — Přesunout hardcoded API klíč do env

V `src/components/content/upcoming-events.tsx` je **natvrdo zapsaný API klíč** k 44rap API. Je to v gitu a v klientsky dostupném kódu. I kdyby šlo o „jen čtecí“ klíč, patří do prostředí (`process.env`), ne do repozitáře.

Doporučení: klíč přesunout do `.env` (`RAP44_API_KEY`), doplnit do `.env.example`, starý klíč rotovat. Zároveň `.env.example` neuvádí `API_SECRET_KEY`, který `withAuth` vyžaduje — doplnit.

## 5 — SEO: jen 402 z 8 366 entit v sitemap

Sitemap pouští jen AUTHORITATIVE entity (práh 70, per-typ 60–80). Reálně to je **402 entit**, a rozpad je nezdravý: album 212/604, artist 145/278, ale **track jen 22 z ~7 151** a taxonomie (žánry, styly, labely, producenti, scény) **0**. Pro web, který má žít z organické návštěvnosti, je to největší nevyužitá páka.

Doporučení:
- U taxonomií a labelů rozvolnit prahy nebo doplnit chybějící signály (delší popis, FAQ, obrázek) — jsou to silné long-tail stránky.
- U tracků rozhodnout strategii: buď je systematicky dovybavit (bod 6) a práh držet, nebo je nechat noindex a nesázet na ně.
- Přidat kontrolu, kolik URL sitemap obsahuje (aby se regrese poznala).

## 6 — Kvalita tracků (nedokončený PLAN-TRACK-CONTENT)

Z ~7 151 tracků je **~3 400 noindex** a průměrný SEO score je **40** (cíl v plánu byl 45+). Většina stubů má přitom dost faktů (album, artist, délka, feat, žánr, label) na to, aby šla postavit slušná stránka bez AI — přesně jak navrhoval `PLAN-TRACK-CONTENT.md`.

Doporučení: dostavět šablonu z faktů pro zbylé stuby, vyčistit zbytky „AI slopu“, a po každém kroku rebuild cache + validace. Cílem je posunout avgScore a počet indexovatelných tracků.

## 7 — Zmenšit search payload

`/api/search-index` servíruje **2,8 MB JSON** a klient si z něj staví MiniSearch index v prohlížeči. Na mobilu je to znát (stahování + CPU). Pro 8 366 dokumentů to jde udělat lépe: předpočítat serializovaný index (MiniSearch umí `toJSON`/`loadJSON`), omezit korpus na indexovatelné entity, nebo hledat na serveru.

## 8 — Dokumentace do souladu s realitou

README, ROADMAP i `planner/state.md` tvrdí **1 701 entit / 427 tracků / žádné testy** — realita je 8 366 entit a testy existují. Zastaralá čísla matou při plánování (přesně to se stalo v předchozím auditu).

Doporučení: aktualizovat počty a odstranit zmínky o `theme`/`mood`, doplnit, že testy/lint existují, a doplnit dnešní opravy (youtube schema).

## 9 — Úklid `scripts/` a konvence pro agenty

Ve `scripts/` je **212 souborů** (104 py, 97 ts; 25× `fix-*`, 24× `import-*`, 12× `strip-*`, …). Většina jsou jednorázové migrace, ale nejsou oddělené od živé pipeline a chybí jim rozcestník. Zároveň v projektu **není `CLAUDE.md`/`AGENTS.md`**, takže každý nový agent (i já) znovu objevuje konvence.

Doporučení: `scripts/README.md` s rozdělením na „živá pipeline“ vs. „hotové jednorázovky“, hotové migrace přesunout do `scripts/archive/`, a krátký `CLAUDE.md` s pravidly (pouze lokálně, scope CZ/SK, fakta místo AI, jak pouštět gate).

## 10 — Kód a UX (průběžně)

Největší soubory (`NetworkCanvas.tsx` 1000 řádků, `graph-query.ts` 903, `page-helpers.tsx` 896, `schema-org.ts` 832) nejsou akutní problém, ale dělení by usnadnilo údržbu. Na UX straně stojí za zvážení sdílecí karty entit, časová osa alb podle roku a doladění filtrů ve vyhledávání.

---

## Rychlé výhry (do jednoho odpoledne)

1. Commitnout dnešní opravy.
2. Přesunout 44rap klíč do env + doplnit `.env.example`.
3. Vyřešit `/akce` v navigaci (napojit nebo skrýt).
4. Aktualizovat čísla v README/ROADMAP.
5. Založit CI workflow se stávajícími gate skripty.

## Větší tahy (naplánovat)

6. Rychlý build (bod 2) — odblokuje CI i častější deploy.
7. SEO a kvalita tracků (body 5–6) — největší byznysový dopad.
8. Search payload (bod 7) a úklid skriptů (bod 9).
