# 4rap.cz (rap-knowledge-graph) — Roadmapa

> **Stav:** Live na 4rap.cz. 15 336 entit (13 typů), 66 344 hran, Next.js 16 + MDX. Branch `main`.
> **Aktualizace:** 2026-12-23 · vstup z `planner/state.md` a živého ověření repozitáře
> **Formát:** atomické tasky (~5 min), řazené Základ → Funkce → Marketing → Dokumentace. Builder je čte a odškrtává.

## Co to je
Operační systém pro českou rapovou scénu — propojená znalostní báze interpretů, alb, labelů, lokalit, producentů, žánrů.

## Cíl
Zpevnit data pipeline (zelený build gate) a rozšířit obsah (scope rule: CZ/SK rap only).

---

## Fáze A — Data pipeline: zelený build gate (Základ, nejvyšší priorita)

> **Proč:** Validační gate musí zůstat zelený před každým obsahovým nebo importním zásahem.

- [x] A1: Opravit `artist_filip-konvalinka` — doplnit `id` + `slug` do `meta.json` (5 min)
- [x] A2: Opravit `artist_if` — doplnit `id` + `slug` do `meta.json` (5 min)
- [x] A3: Rozhodnout osud 2 prázdných MDX (`artist_filip-konvalinka`, `artist_if`) — doplnit obsah NEBO odstranit entity (5 min)
- [x] A4: Vyčistit dangling relations — odstranit/opravit odkazy na rozbité entity z 5 alb (`album_2-mouchy-1-ranou`, `album_if`, `album_rap`, `album_rep`, `album_stop-play`) (5 min)
- [x] A5: Opravit `article_nenadavam-protoze-me-to-bavi` — klíč `"relations"` mimo registry (5 min)
- [x] A6: Spustit `npm run cache:validate` — ověřit 0 errors (5 min)
- [x] A7: Spustit `npm run cache:build` — rebuild cache po opravách (5 min)
- [ ] A8: Ověřit, že build gate je zelený — `npm run build` exit 0 (5 min)

## Fáze B — Testy a regresní ochrana (Základ)

> **Proč:** Build cache má 295 podpůrných skriptů a potřebuje automatizovaný regresní gate.

- [x] B1: Přidat `"test"` script do package.json (cache smoke test a 149 testů)
- [x] B2: Přidat `"lint"` script do package.json
- [x] B3: Napsat 1 test na `cache:validate` — assert 0 errors (5 min)
- [x] B4: Napsat 1 test na build cache konzistenci (cache novější než poslední MDX edit) (5 min)
- [ ] B5: Zelený lint gate — 349 warnings a 1 error v `src/lib/ai/ask.ts` je třeba vyřešit

## Fáze C — Obsah: rozšíření (Funkce)

> **Proč:** Víc kvalitního obsahu = víc SEO návštěvnosti = víc hodnoty platformy.

- [x] C1: Doplnit 33 chybějících `description` do meta.json (SEO) — batch skript (5 min)
- [x] C2: Rozhodnout osud 9 stub entit — dokončit obsah NEBO vyřadit (5 min)
- [x] C3: Ověřit import z raw-data (`15profilu/`, `9rappers/`, `10/`, `genre/`) — entity konzistentní (5 min)
- [x] C4: Přidat 1 nového interpreta (workflow: 1 rapper = 1 commit) (5 min)
- [ ] C5: Rozšířit lokality — 1 nové město/region CZ/SK (5 min)

## Fáze D — Marketing a vnímání (Marketing)

> **Proč:** Zlepšit vnímání projektu navenek — landing, OG image, SEO, dokumentace.

- [x] D1: Ověřit OG image — správně se renderuje na sdílení (5 min)
- [x] D2: Ověřit homepage + `/raperi/` + `/lokality/` po rebuild (5 min)
- [ ] D3: Ověřit sitemap.xml + robots.txt (5 min)
- [ ] D4: Zkontrolovat structured data (JSON-LD) na detailu interpreta (5 min)
- [ ] D5: Ověřit, že `/hledat` fulltext funguje (5 min)

## Fáze E — Dokumentace (Dokumentace)

> **Proč:** README je výborné, ale cache tvrzení bylo zastaralé. Udržet dokumentaci v sync s realitou.

- [x] E1: README aktualizovat podle živého cache/stavu projektu
- [x] E2: ROADMAP aktualizovat podle skutečného stavu
- [x] E3: Odstranit kořenový `amp` soubor; nebyl součástí produktu a obsahoval pouze npm warning

---

## Blokery
- **Scope rule:** CZ/SK rap only, foreign feat-only = DELETE.
- **Obsah:** obsahová databáze je validačně zelená, ale rozsah a kvalita jednotlivých entit se stále liší.
- **Lint gate:** `npm run lint` neprochází kvůli 1 erroru a 349 warnings.
- **Deploy:** Bez explicitního povolení se nedeployuje (Vercel).
