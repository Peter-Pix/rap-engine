# PLAN — ZDROJE DAT + OVĚŘOVACÍ PIPELINE
_Created: 16. 10. 2026 · princip: neopakovat chyby, robustní data, žádné halucinace_

## TL;DR
Každý zdroj má **roli**: autorita (strukturovaná fakta) vs signál (naznačí → ověřit).
Žádný fakt nejde do DB bez **source URL**. AI/transkript = signál, NIKDY autorita.

---

## 1. KLASIFIKACE ZDROJŮ

### A. AUTORITA (strukturovaná, nezávislá, ověřitelná)
| Zdroj | Co dává | Spolehlivost | Past |
|---|---|---|---|
| **Wikipedia cs/sk** | biografie, diskografie, data, lokace | ⭐⭐⭐⭐ | jen ~100 umělců, ne underground |
| **Discogs** | alba, tracklisty, label, roky, cover | ⭐⭐⭐⭐ | potřebuje API token; `role:Main`≠own |
| **Deezer** | alba, tracky, cover, label | ⭐⭐⭐ | `release_date`=remaster; cizí namesake |
| **MusicBrainz** | MBID, alba, tracklisty | ⭐⭐⭐ | špatné pokrytí CZ underground |
| **YouTube API (oficiální kanál)** | diskografie, data vydání, featy | ⭐⭐⭐ | `- Topic` = auto-gen, ne umělcův kanál |

### B. SIGNÁL (naznačí fakt → musí se ověřit autoritou)
| Zdroj | Co naznačí | Jak ověřit |
|---|---|---|
| **YouTube transkript (rozhovory)** | biografie, kolaborace, lokace, příběhy alb | ověřit proti Wikipedia/Discogs/2. zdroji |
| **Články / rozhovory (text)** | stejné | ověřit proti autoritě |
| **Rap Monitor (Peterova AI apka)** | ⚠️ AI-generated → **NEPOUŽÍVAT jako obsah** | nikdy (viz Fáze 2.2) |

### C. ZAKÁZANÉ (nikdy jako zdroj dat)
- AI-generovaný text (Rap Monitor themes/moods/eseje)
- Volné párování podle jména (musí být strukturované ID)
- Fan count / views jako jediný ukazatel identity

---

## 2. OVĚŘOVACÍ PIPELINE (ze signálu → fakt)

```
SIGNÁL (transkript/článek říká: "narodil se v X")
   │
   ├─ 1. ZAZNAMENAT jako claim (ne fakt!) + zdroj URL + timestamp
   │
   ├─ 2. OVĚŘIT proti 1 autoritě (Wikipedia/Discogs/Deezer)
   │      ├─ souhlasí → FAKT (status: verified, 2 zdroje)
   │      ├─ rozpor → NEPOUŽÍVAT (status: disputed)
   │      └─ autorita mlčí → OVĚŘIT 2. nezávislým signálem
   │             ├─ 2 signály souhlasí → FAKT (status: verified-low)
   │             └─ jen 1 signál → CLAIM (nezobrazovat jako fakt!)
```

**Pravidlo min. 2 zdrojů** zůstává. Transkript NIKDY sám nestačí.

---

## 3. ANTI-HALUCINAČNÍ PRAVIDLA (z lekcí Fáze 0–2)

1. **Zdroj dat klasifikovat PŘED použitím** (autorita vs signál vs zakázané).
2. **Strukturované ID > volný text** — párovat jen přes ID (MBID, Deezer ID, YT channel ID).
3. **Deezer `release_date` = remaster**, ne originál → rok ověřit 2. zdrojem.
4. **Fan count / views NENÍ identita** — validovat podle obsahu (alba), ne popularity.
5. **`- Topic` kanál ≠ umělcův kanál** — auto-generovaný.
6. **Cizí namesake** (PTK→German rapper, Smack→Swiss) → ověřit country/obsah.
7. **AI text nikdy jako obsah** — jen fakta do MDX.
8. **Délka není kvalita** — dlouhý AI text projde SEO gate, ale je slop.

---

## 4. CO TEĎ DĚLAT (pořadí)

### Krok 1 — YouTube kanály umělců (autorita, páteř)
- `search.list` (type=channel) → najít oficiální kanál + `- Topic` kanál
- Zapsat `youtubeChannelId`, `youtubeHandle`, `youtubeUrl`, `youtubeSubs`
- **Jen při vysoké jistotě** (přesná shoda jména + hudební obsah)
- Cena: ~278 search = 27 800 units → 3 dny (limit 10k/den)

### Krok 2 — Transkripty rozhovorů (signál → ověřit)
- Najít rozhovory/podcasty interpretů (search `q=jméno rozhovor`)
- `youtube-transcript-api` (funguje, čeština auto-gen dostupná)
- Vytáhnout claimy (biografie, lokace, kolaborace, příběhy)
- **NIKDY nepsat rovnou do DB** → claim → ověřit proti autoritě

### Krok 3 — Ověření claimů proti autoritě
- Wikipedia (27 umělců bez MBID má článek)
- Discogs (potřebuje token — viz níže)

### Krok 4 — Underground (107 bez Wiki/MB)
- **Discogs token** (Peter dodá) → alba, tracklisty, labely
- Jinak manuální / nechat jen feat vazby

---

## 5. OTEVŘENÉ OTÁZKY PRO PETERA

1. **Discogs token** — vytvoříš? (nejlepší pro underground 107 umělců)
2. **YouTube kvóta** — free 10k units/den. Chceš kanály nejdřív (3 dny) nebo videa?
3. **Transkripty** — chceš, abych začal s pár pilotními rozhovory (např. Viktor Sheen RECAST)
   a ukázal, jaké claimy se dají vytáhnout + jak je ověřím?

---

## 6. METRIKA ÚSPĚCHU
- 0 faktů bez source URL
- 0 AI obsahu v MDX
- Každý claim buď verified (2 zdroje) nebo označen jako claim (nezobrazen jako fakt)
- Umělci: YouTube channel ID (cíl 200+), MBID (144 → max možný), Discogs (nově)
