# Kreditní dávky nových alb (22. 12. 2026)

## Průběh

| Dávka | Alb | Featuring kreditů | Beat kreditů | Nových entit | Label info |
|---|---|---|---|---|---|
| 1 (offset 0) | 100 | 322 | 66 | 95 | 36 |
| 2 (offset 100) | 100 | 623 | 126 | 177 | 56 |
| 3 (offset 200) | 108 | 527 | 83 | 34 | 52 |

Producenti (samostatné dávky): **626 + 620 + 468 = 1 714 kreditů**; 294 nových producentů, 18 orphan bez vazby odstraněno.

## Výsledný stav

- **1 007 alb / 13 094 tracků / 607 interpretů / 373 producentů / 145 labelů**
- **2 667 tracků s featuringem**
- **2 339 tracků s produkčním kreditem**
- **635 alb s navázaným labelem**
- **69 labelů s katalogovými čísly**
- 164 profilů s Discogs diskografií

## Kvalita

- validace **0 errors**, unit testy zelené, content check bez regrese
- 0 duplicitních Discogs ID / titulů, 0 chybějících protivazeb
- orphan už jen **4**: 2 články, 1 žánr, 1 lokace
- 18 producentů bez jediné vazby uklizeno do `.backups/orphan-producers-20261222/`
- 266 entitám doplněn `publishedAt`

## Co to znamená

Nově mají i importovaná alba reálné kredity: kdo produkoval, kdo hostuje. Featuring graf je nyní **2 667 tracků** a produkce **2 339 tracků** — to je hlavní obsahová hodnota celé discography vlny.

## Poznámka k rozsahu

Kreditní import vytvořil profily i pro zahraniční hosty (Afu-Ra, Big Shug, Guilty Simpson…). Jsou doložení na Discogs, ale jejich stránky jsou zatím tenké (`partial`). Doporučuji jim nastavit `noindex` do doplnění obsahu, případně je vést jen jako jména bez plnohodnotné stránky.

## Zbývá legacy

- 372 alb bez labelu (bez Discogs label metadat)
- 45 alb bez tracků (bez zdroje)
- 830 tracků bez alba / 42 bez interpreta
