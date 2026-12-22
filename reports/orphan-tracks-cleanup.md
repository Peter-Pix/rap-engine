# Dočištění orphan tracků (22. 12. 2026)

## Analýza

- celkem orphan tracků: **830**
- jednoznačně dolinkovatelné (unikátní album): 76
- duplicity už v albu: 96
- více kandidátů: 40
- bez kandidáta: 630
- s inbound vazbou (claim): 1
- zdroje: 658 unknown, 143 rap-monitor, 29 deezer-tracklist

## Rozhodnutí

- **19 tracků dolinkováno** na album (strict: pouze alba daného interpreta, bez duplicitní signatury)
- **810 tracků archivováno** do `.backups/archived-orphan-tracks-20261222/`
- **1 track ponechán** — má inbound vazbu z claimu, nesmí zmizet
- 41 tracků dostalo `primaryArtist` z alba (kolektivy povoleny v `primaryArtist`)
- Archivované stránky jsou pryč (404); neměly žádné interní odkazy

## Stav po

- tracky: **12 284** (z 13 094)
- tracky bez alba: **1** (ten s claim vazbou)
- tracky bez interpreta: **1** (tentýž)
- validace **0 errors**, unit testy zelené
- alba bez tracků: 45 (bez `tracks.json`, nelze dolinkovat)
- alba bez labelu: 372 (bez Discogs label metadat)
- orphan entity: 4 (2 články, 1 žánr, 1 lokace)

## Proč jen 19, když analýza říkala 76

Analýza počítala i globální shodu titulu napříč všemi alby. Při zápisu jsem použil přísnější pravidlo: jen album **daného interpreta**. Zbylých 57 mělo jen globální shodu, což je u obecných názvů riziko špatného alba — archivováno, ne hádáno.
