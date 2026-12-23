# PLAN FÁZE 3 — DATA GAPS + KONZISTENCE GRAFU

## Fáze 3.0 — OPRAVA KONZISTENCE (PRVNÍ, blokující)
Dvě reálné nekonzistence objevené 16. 10. 2026:

### 3.0.1 — Dangling `aiEstimates` v relations (229 entit)
- 229 entit (129 artist + 98 album + 2 collective) má `relations.aiEstimates`
  s 2 517 dangling refs (1 321 mood + 1 196 theme) na NEEXISTUJÍCÍ entity.
- Fáze 2.2.3 vyčistila jen track `relations.aiEstimates`, NE album/artist/collective.
- `aiEstimates` je mimo RelationsSchema (passthrough) → unknown key, normál. ho skipne,
  ale validator ho měl chytit.
- **Fix:** odstranit `aiEstimates` z relations.json všech 229 entit.

### 3.0.2 — Chybějící zpětná vazba artist→album (53 umělců)
- 53 umělců má `album.relations.artists` → `artist_X`, ale `artist_X.relations.albums`
  NEOBSAHUJE ten album.
- **Fix:** synchronizovat obě strany — doplnit `albums` do artist.relations
  podle `album.relations.artists`.

## Fáze 3.1 — Artist gaps (176 bez alba)
Po 3.0.2 klesne na ~123. Pak tier:
- **Tier 1:** umělci s tracky (uživatelský dopad)
- **Tier 2:** umělci bez tracků

## Fáze 3.2 — MBID doplnění (134 chybí)
MBID = klíč k Discogs/MB lookup → nutné pro automatizaci.

## Fáze 3.3 — Verifikace (180 → 0)
3 zdroje (Wikipedia + Discogs + MB) → `verification.sources` + `verification.date`.

## Fáze 3.4 — SEO
- Schema.org JSON-LD (váha 10) — realizovatelné
- FAQ (váha 5) — realizovatelné
- Backlinks (váha 15) — NELZE generovat → samostatný projekt

## Pravidla
- Dry-run → backup → write → commit → testy 118/118
- **POUZE LOKÁLNĚ** (Peterův pokyn 16. 10. 2026) — žádný push/deploy
- Jeden krok = jeden commit
