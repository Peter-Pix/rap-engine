# Audit cizích tracklistů (21. 12. 2026)

Discogs mapování odhalilo 3 alba s tracklistem z nesouvisejícího releasu:

| Album | Špatný Discogs release | Správný release | Co se stalo |
|---|---|---|---|
| Originál (Ektor) | 1960426 — Equator (1985) | 15486121 — Original (2020) | 10 tracků z britské reggae desky |
| Originál (Deluxe) | 1960426 — Equator (1985) | 17716798 — Original (Deluxe) (2021) | 10 tracků z Equator |
| Teraz už naozaj (DMS) | 3671538 — Los Animaloides (2012) | 4449889 — Teraz Už Naozaj (2008) | 6 deep-house remixů |

**Provedeno:** 26 cizích track entit odstraněno (záloha `.backups/foreign-tracklists-20261221/`), Ektor tracklisty nahrazeny skutečnými (10 + 5 deluxe), DMS album přeřazeno z artist_separ na collective_dms, tracklist odstraněn a stránka dočasně noindex do doplnění.

**Prevence:** `scripts/discogs-credits.py` už páruje podle release ID; další importy musí projít kontrolou shody názvu releasu a tracklistu (viz tento audit).
