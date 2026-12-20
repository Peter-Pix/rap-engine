# 4RAP Sentinel — privátní evidence důkazů (fáze 2)

Soukromá databáze faktů běží na existujícím Supabase projektu v samostatném
schematu `sentinel` s dedikovanou rolí `sentinel_app`. Veřejný web i git repo
neobsahují žádná data z evidence — jen schéma a CLI.

## Soubory

- `schema.sql` — DDL (aplikuje se přes Supabase Management API, role nemá CREATE)
- `cli.py` — `seed` (idempotentní pilot), `status`, `approve <fact_id>`, `revoke <fact_id> --reason ...`

## Spuštění

```bash
# env: SENTINEL_DATABASE_URL (v .env.local, gitignored),
#      SENTINEL_EVIDENCE_DIR (default ~/Private/4rap-sentinel/evidence)
.venv-analytics/bin/python scripts/sentinel/cli.py seed
.venv-analytics/bin/python scripts/sentinel/cli.py status
.venv-analytics/bin/python scripts/sentinel/cli.py export      # reports/sentinel-approved-export.json
.venv-analytics/bin/python scripts/sentinel/cli.py approve fact_album_sativa.track_count.v1 --reason "Apple Music ověřeno"
.venv-analytics/bin/python scripts/sentinel/visibility-gate.py  # povinný test před přepnutím
```

## Pravidla

- Každý fakt má snapshot zdroje (hash odpovědi + privátní kopie), observation
  (výňatek + hash) a evidenci podporuje/odporuje.
- Nový fakt má `pending_validation`. Publikaci povolí jen `decision` řádek
  (approve) — `approved` stav bez rozhodnutí nikdy nevznikne.
- Citlivé údaje (občanská jména, rodina, zdraví, obvinění, beefy) patří do
  fronty `human_review` a vždy vyžadují rozhodnutí člověka; sem se seedem
  nedostávají.
- `fact_evidence` odkazuje výhradně na `observation`; žádná citace „na celý profil“.

## Data Integrity Center (fáze 3)

- Webové rozhraní na **`/sentinel`** (privátní, noindex, bez odkazů z webu).
- Login operátorským tokenem (`SENTINEL_ADMIN_TOKEN`); dashboard s frontami,
  detail faktu s důkazy a historií, rozhodnutí approve/reject/revoke/request_evidence.
- E2E test jen s `E2E_SENTINEL=1` (CI nemá přístup k privátní DB).
- **AI šablony (fáze 5):** `/api/ask` odpovídá na faktické dotazy jen ze schválených faktů
  (`src/lib/sentinel/answer.ts`); neschválený fakt = odmítnutí se stavem, ne odhad. `approve` vyžaduje důkaz.

## Pilotní obsah

- **Releasy:** Sativa (12/34/11. 11. 2024), Tetris (16/52/2012-10-29, Ektor + DJ Wich),
  Strapovo EP (2007) — 10 faktů `pending_validation`, zdroj Apple Music / strapo.sk.
- **Rozhovory:** 5 pilotních interview (Ektor, DJ Wich) → 58 claimů jako fakty
  `needs_review` (mluvčí bez diarizace, transformace `speaker_unverified_legacy`);
  observation nese video ID + čas výroku (`media_ref: <youtubeId>#t=<sec>`).
- **Kredity:** `fact_album_tetris.produced_by.dj-wich.v1` — `needs_review`, evidence
  přiznává, že kredit alba nedokazuje produkci konkrétních nahrávek.
