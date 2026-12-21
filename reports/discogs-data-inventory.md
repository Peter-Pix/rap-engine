# Discogs — co dalšího můžeme vytěžit (inventura 21. 12. 2026)

Vzorek: 21 alb s `discogsReleaseId` + 5 interpretů + 3 labely. Surová data: `reports/discogs-data-inventory.json`.

## 1. Pokrytí polí na našich 21 releasech

| Pole | Pokrytí | Poznámka |
|---|---|---|
| Žánry/styles | 12/21 | použitelné pro taxonomii |
| Země vydání | 21/21 | CZ/SK geografie |
| Label + catno | 21/21 | 13 unikátních labelů, catno často chybí |
| Identifikátory | 10/21 | Barcode 12×, Matrix/Runout 6×, Rights Society 1× |
| Companies | 11/21 | Mastered At 5, Recorded At 4, Mixed At 4, Distributed By 3 |
| Album credits | 14/21 | Producer 25, Music By [Beat] 10, Mixed/Mastered 5, Cover 5… |
| Track credits | 6/21 | **Featuring 95**, Producer 73, Guitar 4… |
| Durations | 11/21 kompletní | 10 alb bez durations |
| Master ID | 4/21 | pozor na záměnu namespace (viz níže) |
| Community rating | 21/21 objekt, ale často 0 hlasů | Airon 9×/4.22, AK-47 5×/4.2 |
| Have/want | 16/21 | popularitní signál |
| Videos | 0/21 | nic k použití |
| Data quality | Correct 7, Needs Vote 13 | flag, ne pravda |

## 2. Vysoká hodnota + snadná verifikace

### A. Featuring kredity (95 kreditů, 79 interpretů)
- 41 už v DB, **38 mimo DB** (eLPe, Logic, Last, Tay, Martin Císar, Mišo Biely, PAT, Claudia, Napoleon, Rida Radar, Pokyman, Samo Tomeček…).
- Model už má `FEATURES`; stačí parsovat track-level `extraartists` role „Featuring“.
- Dnes má `FEATURES` 1 267 z 8 246 tracků — doplnění = reálný collab graf.
- Riziko: homonyma (Logic, Rest, Kali) → mapovat jen exact + ručně potvrdit.

### B. Identita interpretů (139 artistů s `discogsId`)
- Discogs vrací: realname, aliases, namevariations, members, groups, urls, images.
- Příklady: Separ = Michael Kmeť, skupiny Gramo Rokkaz + DMS; Hasan = Josef Andreas, Milion+; Maniak = DRM; Robin Zoot = Robert Pouzar, Milion+.
- Dnes: 129/278 realName, aliasy spíš ručně. Doplnění = lepší dedup, hledání, vazby na kolektivy.
- 139 requestů ≈ 3 minuty.

### C. Labely: ID + catalog numbers (13 labelů z release)
- Bigg Boss 208 releasů, Milion+ 139, MejDej 2… (crawl `/labels/{id}/releases`).
- Naše labely: 76 entit, **0 discogsId, 0 catno** → snadné doplnění z release dat.
- Riziko: „Not On Label (self-released)“ nejsou labely — přeskočit.
- Přínos: label stránky s katalogem, objevování alb mimo naši DB.

### D. Producenti přes „Music By [Beat]“ (13 kreditů)
- Role `music by` / `music by [beat]` náš parser zatím nezná.
- R!OT: 10 beatmakerů (Coarri, Diamond Productions, Dope Orchestra, RunAway Muzik, Sinima Beats, Scott Styles, Sean Mudrz, Street Empire Music, Tony Fadd, Zdeněk Urbanovský).
- Season (Děti z Ballerbynu), Vibe Chief (Maniak vs Gey), Mike T (Nelituju Ničeho).
- Někteří už založeni; zbytek = kandidáti s Discogs ID.

### E. Vydání/edice alba (formát, země, identifikátory)
- CD 13×, File 5×, Deluxe 1×, Limited 1×, Numbered 2×.
- Barcode/Matrix = jednoznačné ID edice, použitelné pro párování s Deezerem a ověření „Deluxe vs base“.
- Master versions fungují (Original 3 verze, Sativa 3), ale **master_id ≠ release_id** — viz past níže.

## 3. Střední hodnota / práce navíc

- **Diskografie interpreta** (`/artists/{id}/releases`): Ektor 67 releasů (14 Main, 42 Appearance), Separ 177 (19 Main, 80 Appearance), Hasan 73, Robin Zoot 57, Maniak 46. Role Main/Producer/Remix/TrackAppearance = hotový index pro druhou vlnu. Pro track-level kredity je potřeba fetchnout release.
- **Studia a companies**: Recorded At / Mixed At / Mastered At (Star Works Studio, IO.LAB…) — chtělo by nový typ entity `studio` + vazby; zajímavé, ale schema práce.
- **Label hierarchy** (parent/sublabels): u Bigg Boss/Milion+/MejDej prázdné; jinde může být.
- **Community rating / have / want**: popularity signál, ale subjektivní a řídké.
- **Release notes**: 11/21, volný text — jen jako vodítko, ne autorita.

## 4. Nízká hodnota / rizika

- **Videa**: 0 na našich releasech.
- **Marketplace ceny**: irrelevantní pro znalostní graf.
- **Uživatelské sbírky/wantlisty**: privacy + mimo scope.
- **ISRC**: Discogs typicky nemá; barcode jen u fyzických edicí.

## 5. Past: master_id vs release_id

Discogs má dva namespace se stejnými čísly:
- `release 1960426` = **Equator (1985)**, ale `master 1960426` = **Original (Ektor)**.
- `release 3671538` = **Los Animaloides (2012)**, ale `master 3671538` = **Teraz Už Naozaj (DMS)**.

Původní import použil `master_id` jako `release_id` → odtud cizí tracklisty. **Pravidlo:** master_id nikdy neposílat na `/releases/{id}`; vždy ověřit title + artist + year proti albu. Do importérů doplnit guard.

## 6. Doporučené pořadí (hodnota vs. práce)

| # | Úloha | Přínos | Odhad |
|---|---|---|---|
| 1 | Featuring kredity (95) + beat role (13) | collab graf, produkce | 1–2 h |
| 2 | Identita 139 interpretů (realname/aliasy/členství) | dedup, hledání, kolektivy | 2 h |
| 3 | Labely: ID + catno (13) + katalog Bigg Boss/Milion+ | objevování alb | 2–3 h |
| 4 | Durations + edice (formát, barcode) | kvalita stránek, párování | 1–2 h |
| 5 | Diskografie 139 interpretů (role Main/Producer) | tisíce releasů, další alba | 1–2 dny |

**Nedoporučuji** cpát do grafu ratings a notes jako fakta — jen jako `extraMeta` s příznakem „komunitní data“.
