# 4rap.cz — opravy a adversarial E2E audit

17. 12. 2026 · production build + systémový Chrome, desktop a iPhone 13 viewport

## Výsledek ověření

- **195 E2E testů prošlo, 0 selhalo, 55 správně přeskočeno** podle viewportu.
- **128 unit/datových testů prošlo.**
- Production build: **9 072 staticky generovaných stránek**.
- TypeScript: bez chyb. ESLint: **0 errors**; 350 převážně starých warnings.
- Formuláře a AI stream byly mockované. Neodeslal se žádný produkční e-mail ani LLM request.

## Opravené technické chyby

### Cesta

- Změna interpreta okamžitě skryje výsledek, popis i sdílení.
- Výsledek se vykreslí jen pro dvojici, pro kterou byl spočítán.
- Změna vstupu zneplatní letící request přímo v eventu; pozdní response se zahodí.
- Sdílená URL se zapisuje synchronně přes `history.replaceState`, takže nezůstane za výsledkem pozadu.
- Deep-link se po načtení/reloadu spočítá znovu. Neznámá ID mají kontrolovaný stav.

### Producenti a srovnání

- Katalog producentů = `type=producer` ∪ osoby s ověřeným `PRODUCED_BY` kreditem.
- Výsledek: **57 producentů**, z toho 15 původně vynechaných. DJ Wich je v katalogu jednou, se 304 kredity.
- Common Ground nově ukazuje **Společné projekty** s oddělenými rolemi interpret/producent.
- Produkce alba se netvrdí jako produkce každé skladby.
- Gauge je pojmenovaný „podobnost metadat“, ne jako důkaz spolupráce.

### Hledání a listingy

- Jednotná normalizace diakritiky, velikosti písmen a whitespace v `/hledat`, `/raperi`, ostatních listingech i `/api/listing`.
- Přesný název → prefix → začátek slova → výskyt → fuzzy. `Grime` a `Milion+` jsou při přesném dotazu první.
- Facetové počty se počítají před zvolenou kategorií a před limitom 50; kategorie už nemizí po kliknutí.
- Omezený výsledek explicitně hlásí „Zobrazeno X z Y“.
- Server-side listing zahazuje pozdní odpovědi a bezpečně clampuje limit/offset.
- České tvary výsledků pokrývají 0, 1, 2–4, 5+ a 21.

### Navigace, formuláře, AI

- Desktop `Objevuj` má pinned stav: hover/click se nezruší a navigace menu zavře.
- Mobilní drawer se po navigaci zavře.
- Dvojí submit v téže event smyčce pošle jen jeden request u homepage formuláře, městské přihlášky i AI.
- Formulář předem uvádí e-mail a orientační laťku 2 alba / 15+ tracků.
- AI copy už nedává absolutní garanci „žádné halucinace“; ukazuje zdroje a nejistotu.

### Rate limit

- 61. skutečné HTML načtení vrátí 429, `Retry-After` a odkaz domů.
- 31. API request vrátí JSON 429 s `Retry-After`.
- Next 16 spolkne standardní RSC markery před middlewarem; oprava používá `next-url`, který na router requestech zůstává.
- 65 RSC/prefetch requestů už nevyvolá uživatelské 429.

### Sticky jump-nav a SEO

- Jump-nav byl ve wrapperu vysokém jen jako nav, takže se neměl kde přichytit. Je přímo v dlouhém `<main>` a sticky funguje na obou viewportech.
- Cache builder má poslední deterministický noindex gate: chybějící fakta nebo obsah <400 znaků → `noindex + isStub`.
- Tím se opravilo **1 222 tenkých indexovatelných skladeb**. Aktuálně: 8 257 tracků v cache, 0 tenkých bez ochrany.
- Tři skladby se zastaralými flagy po doplnění faktů byly individuálně zkontrolovány a uvolněny.
- Dame `100RY` dostal vazby na DMS Records/rap a doložený kontext z alba.

## Ověřené datové opravy

- **MC, ktorý vedel priveľa** patří Strapovi. Oficiální `strapo.sk` potvrzuje EP z roku 2007. Opraveno album, všech 10 tracků a opačné vazby; URL zůstaly zachované.
- **Sativa** — Apple Music potvrzuje 12 skladeb, 34 minut a 11. 11. 2024. Obsah i metadata opraveny.
- **Tetris** — Apple Music potvrzuje Ektor & DJ Wich, 16 skladeb, 52 minut a 29. 10. 2012; aktuální edice ℗2020 Golden Touch. DJ Wich je interpret i producent.
- **Airon Meidan** — 13 duplicitních párů odstraněno, počet 13 a nepodložené srovnání s průměrem odstraněno.
- Celkem **60 přesných duplicit v 7 alb** mergnuto. Konflikty v délce/ISRC/datům: 0. Duplicitní složky jsou recoverable v `.backups/exact-album-track-dedup/20261217-223720` (gitignored).

Zdroje:
- https://www.strapo.sk/
- https://music.apple.com/us/album/sativa/1778731473
- https://music.apple.com/us/album/tetris/1539042686

## Trvalá ochrana

- `e2e/` obsahuje Cestu, producenty, hledání, formuláře, navigaci, rate-limit, SEO, datové regrese a crawl hlavních rout/detailů.
- `scripts/audited-albums.test.ts` hlídá konkrétní opravy i nulový počet přesných duplicit napříč alby.
- `npm run test:e2e:prod` spustí build a production E2E.
- `npm run audit:albums` vytvoří `reports/album-consistency.json`.

## Co zůstává jako redakční fronta, ne automatická oprava

- Audit po opravách hlásí **265 kandidátů** na nesouhlasící deklarovaný počet skladeb a 542 informací o neúplných délkách/datích. To nejsou všechny automaticky chyby: může jít o reedice, bonusy nebo chybějící skladby. Každý záznam potřebuje zdroj a rozhodnutí podle edice.
- `reports/album-consistency.json` obsahuje URL, deklarované/aktuální hodnoty a ID pro tuto frontu.
- E2E nepokrývá poslech audia, skutečné fyzické zařízení, produkční doručení e-mailu ani živý LLM. AI UI bylo ověřeno proti řízenému SSE streamu.
- Crawl ověřil hlavní routy, vzorky všech typů entit a interní homepage odkazy; není to ruční revize všech alb.
