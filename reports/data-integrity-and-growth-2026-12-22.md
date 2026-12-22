# Datová integrita a růst grafu (22. 12. 2026)

## TL;DR

- **1 007 alb / 13 094 tracků / 330 interpretů / 86 labelů / 79 producentů**
- Za dnešní importy: **324 alb** z Discogs diskografií (308 po sloučení duplicit), **4 746 tracků** vytvořeno, **+4 640** netto
- **2 314 tracků s featuringem** (dřív 1 267), **576 tracků s produkcí** (dřív 511)
- **0 chybějících cílů vazeb, 0 duplicitních ID, 0 chybějících protivazeb** album↔artist/label/track
- Validace: **0 errors**, unit testy zelené, content check bez regrese

## Co přibylo na stránkách

### Alba
- **324 importovaných alb** (2020+ 135, 2015–2019 101, 2010–2014 59, pre-2010 33; několik držených/404)
- **308 nových album stránek** po sloučení 16 duplicit
- Každé album má tracklist, interpreta, label/žánr kde byl doložen, a `verification: partial` + `noindex` do doplnění obsahu

### Interpreti
- **330 profilů** (dřív 278); nové profily z featuringů a držených alb
- **164 profilů má Discogs souhrn diskografie** (celkem 8 855 releasů)
- Doplněná občanská jména, aliasy a skupiny (např. Trafik→Mike Trafik, Matys→Martin Matys, Radikal→Radikal Chef)

### Labely a produkce
- **86 labelů**, z toho **17 s katalogovými čísly**
- **511 alb má navázaný label** (zbytek jsou starší alba bez Discogs label metadat)
- **2 314 tracků s featuringem**, **576 s produkčním kreditem**

### Stránky, které to mění
- Profil interpreta: řádek „Diskografie: X releasů · Y hlavních · Z alb · roky“
- Label: „Katalog: … · Discogs: N releasů“
- Track: featuring a produkce
- Album: tracklist + doložená produkce

## Co jsme museli opravit

- **16 duplicitních alb** (import vs. existující) sloučeno; release ID zůstalo jako primární/alternativní
- **6 duplicitních interpretů** sloučeno (Fatte→Dj Fatte, Modr Hory→Modré Hory, Nicholas Nais→Naison, Regie 257→Regie, Koukr→Kamil Hoffmann, Mike Roft→Indigo)
- **3 identitní fixy** podle Discogs: Haha Crew (4145910), Tkx (2470997), Kamil Hoffmann (7135880)
- **62 duplicitních tracků** odstraněno v průběhu vln; finální audit už 0
- **9 stale stub flagů** vyčištěno, **28 chybějících publishedAt** doplněno
- **421 protivazeb label→album** a **10 artist→album** doplněno; 3 vazby kolektivů
- **Featuringy pro kolektivy** (DMS, 58G) povoleny v relation registry
- **22 přesměrování** pro sloučené slugy (staré URL nepadají do 404)

Zálohy: `.backups/graph-integrity-fix-20261222/`, `.backups/discogs-*`.

## Co to znamená pro projekt

1. **Graf je poprvé obsahově souvislý napříč diskografiemi** — od klasiky (1998) po rok 2026.
2. **Každá nová entita je napojená obousměrně**; cizí/neplatné odkazy jsou 0.
3. **Duplicity jsou pryč** — jeden interpret = jeden profil, jedno album = jedna stránka; staré URL redirectují.
4. **SEO je v bezpečí**: nová alba a tracky jsou `noindex`, dokud nedostanou obsah; staré indexované stránky zůstaly.
5. **Featuring graf se zdvojnásobil** — to je hlavní nová hodnota pro „kdo s kým“ a doporučování.

## Zbývající legacy díry (ne z dnešních importů)

- **45 alb bez tracků** (18 alb dolinkováno z `tracks.json` — 208 tracků; zbytek bez zdroje)
- **830 tracků bez alba** a **42 bez interpreta** (starší orphan tracky)
- **498 alb bez labelu** (496 bez Discogs label metadat)
- `album_krtek-forever` dořešeno → Yzomandias & Nik Tendo (MusicBrainz)
- **4 orphan entity**: 2 články, 1 žánr, 1 lokace (taxonomie/editorial, ne chyba)
- 4 okrajové katalogové případy: Törr (2×, metal), JohnyBoss* credit, Jakub Děkan – Srdce (404)

## Doporučený další krok

1. ~~Dolinkovat 18 alb z `tracks.json` a dořešit `album_krtek-forever`.~~ Hotovo (208 tracků).
2. Doplnit kredity (producenti/featuringy) u nových alb — teď je má jen část.
3. Obsah pro nová alba, aby mohla z `noindex` ven.
4. Legacy 830 tracků: rozhodnout, zda je dolinkovat, nebo archivovat.
