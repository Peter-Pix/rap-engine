# Review: prázdné profily umělců — ověření ID a plán obohacení

> **Datum:** 2026-11-28 · **Metoda:** kontrola uložených MBID proti MusicBrainz API (autorita), podle `PLAN-ZDROJE-A-OVERENI.md`
> **Rozsah:** 20 artist entit s `entity.mdx` < 100 B (drafty, `draftReason: minimal-data-2026-06-19`)

## Proč tenhle dokument

Podle `docs/entity-creation-protocol.md` se před plošnou prací dělá **review seznam**. Tohle je on — ne psaní profilů, ale podklad, ze kterého se bezpečně vychází. Klíčové zjištění: **uložená MBID nejsou spolehlivá**, protože vznikla párováním podle jména (přesně past „cizí namesake").

---

## 1. MBID audit (12 entit, které MBID mají)

Ověřeno dotazem `musicbrainz.org/ws/2/artist/{mbid}` — kontrola `country` / `area` / `disambiguation`.

| Artist | MBID | Co MusicBrainz říká | Verdikt |
|---|---|---|---|
| Batrs | `93c75596…` | Batrs, CZ / Czechia, Male | ✅ CZ |
| Debbi | `17394ff8…` | „Czech Singer", CZ, **nar. 1993-05-12**, begin-area **Dortmund**, Female, wikidata Q739328 | ✅ CZ |
| **Domo** | `507a516a…` | **„Pomona Rapper"**, bez země/area, bez vazeb | ❌ **US namesake — MBID odstraněno** |
| Icy L | `7de7ea0c…` | „Patrik Love ICY L", „cz rapper", CZ | ✅ CZ |
| Jakub Dekan | `4fcb7697…` | „Jakub Děkan", CZ / Czechia, Male | ✅ CZ |
| Kenny Rough | `d8b6d95f…` | „Czech hip-hop producer", CZ, **nar. 1991-05-08**, Discogs 1540640 | ✅ CZ |
| Laris Diam | `8cb468bf…` | „Slovak singer", SK, Female | ✅ SK |
| Matej Straka | `9df160be…` | SK / Slovakia, Male | ✅ SK |
| Rnz | `75f66ea9…` | „Slovak rapper", SK, Male | ✅ SK |
| Roseck | `fe6adfef…` | CZ / Czechia | ✅ CZ |
| Skinny Barber | `5eda5103…` | „SKiNNY BARBER", CZ / Czechia | ✅ CZ |
| Slipo | `ea76fbec…` | „Slovak rapper", SK, Discogs 3066290 | ✅ SK |

**Výsledek: 11/12 správně, 1/12 kontaminace (Domo).** Oprava: u `artist_domo` odstraněno špatné `mbid`, do `meta.json` zapsáno `mbidNote` s vysvětlením.

## 2. Entity bez MBID (8)

| Artist | Discogs ID | Zbývající zdroj |
|---|---|---|
| frayer flexking | 7955877 | Discogs (potřebuje token) |
| haha crew | 3565796 | Discogs |
| Jakub Dekan | 3567370 | Discogs (+ MB potvrzeno) |
| Martin Svatek | 3234454 | Discogs |
| Grizzly | — | nic — nutné hledat |
| Joshua | — | nic — nutné hledat |
| Magenta | — | nic — nutné hledat |
| Otis | — | nic — nutné hledat |

## 3. Co z ověřených dat reálně víme

MusicBrainz dává u části entit **strukturovaná fakta** (ne text): zemi (CZ/SK), pohlaví, datum narození (Debbi, Kenny Rough), begin-area (Debbi – Dortmund), alias (Icy L = „Patrik Love ICY L"), profesi v `disambiguation` (Kenny Rough = producent, Laris Diam = zpěvačka), odkazy na Spotify/Deezer/Discogs/Wikidata.

To je **autorita** (⭐⭐⭐ dle PLAN-ZDROJE), ale podle pravidla **min. 2 zdrojů** je MB sám na „verified" málo — u faktů, které půjdou do `meta.json`, je potřeba druhý zdroj (Discogs/Deezer/Wikipedia).

## 4. Návrh postupu (v souladu s pravidly)

1. **Hotovo:** ověření MBID, odstranění kontaminace u Doma.
2. **Doplnit jen strukturovaná fakta do `meta.json`** tam, kde je potvrzuje autorita: `origin`/`country`, `birthDate`, `realName`/alias, externí odkazy. Každé s URL zdroje.
3. **Druhý zdroj** (Discogs/Deezer/Wikipedia) u faktů, které mají být `verification: verified`; jinak nechat `verified-low` / `unverified`.
4. **Profil v `entity.mdx`** stavět jen z ověřených faktů (jméno, odkud, aktivní roky, label, diskografie z grafu). **Nepiš „Kariéra / V čem je unikátní"** — na to chybí editorský zdroj (raw-data profil) a vymýšlet ho by byl AI slop.
5. **Nespěchat na „rich profile"** — u 4 entit bez MBID i Discogs nemáme vůbec nic; tam nechat draft/noindex a označit jako „čeká na zdroj".

## 5. Poznámky ke zdrojům

- **YouTube transkripty = signál, nikdy autorita.** Zatím existuje 1 (`Hard Rico`) v `.data/interview-transcripts.json`. Limit: YouTube Data API **10 000 units/den**; stahování titulků bylo 16. 10. 2026 zabanované (429/403) → whisper.cpp lokálně.
- **AI text (Rap Monitor) = zakázaný** jako obsah.
- **Scope:** jen CZ/SK rap.

---

**K schválení:** (a) doplnit `meta.json` u entit, kde je druhý zdroj; (b) u zbytku nechat draft a označit „čeká na zdroj". Nic se nezapisuje bez review.
