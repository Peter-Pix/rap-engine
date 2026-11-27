# 4rap.cz — GA4 + výkon webu (audit 27. 11. 2026)

## GA4 identifikace
- Account: `370615090` ("Data")
- Property: `536851282` — **4rap_meter**
- Stream: `4RAP_WEB` → `https://4rap.cz`, Measurement ID `G-9SBN9C5869`
- Timezone: Europe/Prague, currency CZK, industry: ARTS_AND_ENTERTAINMENT
- Vytvořeno: 8. 5. 2026 (epoch 1778256693974)

## Naměřená data (posledních 28 dnů: 30. 10. – 26. 11. 2026)

| Metrika | Hodnota |
|---|---|
| Aktivní uživatelé | 668 |
| Noví uživatelé | 657 |
| Relace se zapojením | 415 |
| Míra zapojení | 52,87 % |
| Relace / aktivní uživatel | 0,62 |
| Průměrná doba zapojení / uživatel | 48 s |
| Počet událostí | 8 481 |
| Návštěvy (sessions) | 785 |
| Události / relace | 10,80 |
| Klíčové události (před nastavením) | 0 |

### Země
| # | Země | Akt. uživ. | Noví | Relace | Míra zap. | Doba |
|---|---|---|---|---|---|---|
| 1 | Czechia | 551 (82,5 %) | 541 | 363 | 55,85 % | 46 s |
| 2 | Slovakia | 63 (9,4 %) | 62 | 36 | 49,32 % | 1 min 19 s |
| 3 | United States | 21 (3,1 %) | 21 | 2 | 9,52 % | 2 s |
| 4 | China | 15 (2,3 %) | 14 | 0 | 0 % | 0 s |
| 5 | Germany | 3 | 2 | 1 | 20 % | 18 s |
| 6 | Ireland | 2 | 2 | 2 | 100 % | 1 min 02 s |
| 7 | Russia | 2 | 2 | 0 | 0 % | 0 s |
| 8 | United Kingdom | 2 | 2 | 2 | 100 % | 20 s |
| 9 | Austria | 1 | 1 | 1 | 100 % | 49 s |
| 10 | Canada | 1 | 1 | 0 | 0 % | 9 s |

### Akvizice (28 dní)
| Kanál | Návštěvy | Míra zap. | Doba/relace | Události |
|---|---|---|---|---|
| Organic Search | 627 (79,9 %) | 55,98 % | 42 s | 6 900 |
| Direct | 66 (8,4 %) | 24,24 % | 20 s | 571 |
| **AI Assistant** | 59 (7,5 %) | 66,1 % | 55 s | 598 |
| Referral | 23 (2,9 %) | 34,78 % | 14 s | 87 |
| Unassigned | 9 (1,2 %) | 0 % | 1 min 26 s | 325 |

### Zdroje (7 dní, první user)
| Zdroj/médium | Uživatelé | YoY |
|---|---|---|
| google / organic | 223 | +120,8 % |
| seznam / organic | 56 | +16,7 % |
| (direct) / (none) | 19 | 0 % |
| chatgpt.com / ai-assistant | 14 | +7,7 % |
| bing / organic | 0 | +100 % |
| duckduckgo / organic | 1 | — |

### Top stránky (7 dní, pageviews)
| Stránka | Zobrazení | YoY |
|---|---|---|
| Krimi Dawgz | 196 | +221,3 % |
| PTK | 92 | +217,2 % |
| 4rap.cz — Mapa české rapové scény | 57 | +119,2 % |
| Rappeři | 21 | +75,0 % |
| Mapa české rapové scény | 20 | — |
| Plzeň | 4 | −5 % |
| Labely | 1 | −5 % |

**Realtime (při auditu):** 3 aktivní uživatelé, Czechia.

---

## Co bylo nastaveno (změny provedené 27. 11. 2026)

### 1. Retence dat událostí: 2 → **14 měsíců**
- Před: `eventLevelDataTtlMonthsValue: 2`
- Po: `eventLevelDataTtlMonthsValue: 14`
- Ověřeno API: `admin/dataretention` vrací 14, UI potvrdilo „Hodnoty uchovávání dat jsou úspěšně aktualizovány."
- **Dopad:** bez tohohle bys za 2 měsíce ztratil veškerá detailní data. User-level byl už na 14.

### 2. Klíčové události (konverze) — definováno poprvé
Před: 0 key events (GA nabízelo jen výchozí `purchase`/`qualify_lead`/`close_convert_lead` bez dat).

Nastaveno jako klíčové (`aria-pressed=true`, ověřeno v UI):

| Klíčová událost | Co znamená | Kde se fireuje |
|---|---|---|
| `search` | uživatel hledal a odeslal dotaz | `SearchBar.tsx:145, 257` → `trackSearch()` |
| `search_result_click` | kliknul na výsledek hledání | `SearchBar.tsx:139, 223` → `trackSearchResultClick()` |
| `view_search_results` | GA automatický event pro `/hledat` | auto (enhanced measurement) |

**Dopad:** konečně uvidíš, kolik lidí reálně hledá a najde — to je tvůj nejsilnější signál engagementu, protože obsah je discovery-driven.

### 3. Search Console propojeno ✅

**Původní blocker:** řádek `4rap.cz` v GA linking dialogu byl `inactive` / `cdk-drag-disabled`, checkbox se vůbec nevyrendroval, `Další` zůstalo disabled.

**Skutečná příčina:** `4rap.cz` už byl v Search Console přidružený k **jiné** GA property — `4RAP_ANALYTICS` (account `gifafuck`), stream `4RAP_MAG_WEB`, ID `G-LWVSPCLXC9`. Search Console dovolí **jen jedno** GA4 přidružení na službu, takže nové propojení bylo zablokované.

**Řešení (provedeno):**
1. SC → Nastavení → Přidružení → „Další akce" → „Odstranit přidružení" (potvrzeno: *„Přidružení 4RAP_ANALYTICS bylo odstraněno"*)
2. GA → Admin → Propojení služeb → Search Console → Propojit → `4rap.cz` (Doména) → stream `4RAP_WEB` → Odeslat

**Výsledek (ověřeno na obou stranách):**

| Strana | Stav |
|---|---|
| GA | `4rap.cz` / Doména / `4RAP_WEB` / ID streamu `14843291521` / PPix50@gmail.com / 27. 11. 2026 |
| SC | `Google Analytics GA4` / `4rap_meter` / `Datový stream: 4RAP_WEB` / `4rap.cz` |

Search Console reporty (Výkon, dotazy, CTR, pozice) se v GA objeví za **24–48 h**.

### 4. Otevřený bod: duplicitní GA property

Stará property `4RAP_ANALYTICS` (account `gifafuck`, stream `4RAP_MAG_WEB`, `G-LWVSPCLXC9`) **stále vykazuje živá data** — při kontrole 27. 11. ~23:29 měla 3 aktivní uživatele v realtime a 661 uživatelů / 786 návštěv za listopad, tedy prakticky stejná čísla jako `4rap_meter`.

**Přitom live web posílá jen `G-9SBN9C5869`:**
- `window.dataLayer` obsahuje pouze `config` pro `G-9SBN9C5869`
- v DOM ani ve 12 JS chunkech se `LWVSPCLXC9` nevyskytuje
- zkontrolované routy `/`, `/clanky`, `/skladby`, `/mapa`, `/hledat`, `/alba`, `/raperi` — všude jen `G-9SBN9C5869`

**Nevysvětleno.** Možné příčiny: jiná hodnota `NEXT_PUBLIC_GA_ID` ve Vercel *Preview* prostředí, druhá deploy branch, starý tag na subdoméně, nebo server-side Measurement Protocol. **Dopad:** pokud obě property sbírají stejný provoz, čísla jsou duplikovaná a součty napříč accounty nesedí.

### 5. Co NEšlo nastavit
- **Data-driven attribution** — nedostupné (property nemá dost objemu konverzí).

---

## Výkon webu (Lighthouse 12.8.2, mobile, lab, 27. 11.)

| Metrika | Hodnota | Cíl | Stav |
|---|---|---|---|
| Performance score | **48 / 100** | 90+ | 🔴 |
| LCP | **8,5 s** | < 2,5 s | 🔴 |
| TBT | **1 570 ms** | < 200 ms | 🔴 |
| CLS | **0** | < 0,1 | 🟢 |
| FCP | 1,2 s | < 1,8 s | 🟢 |
| Speed Index | 3,6 s | < 3,4 s | 🟡 |
| Total weight | **2 709 KiB** | — | 🟡 |
| Server response (TTFB home) | **60 ms** | < 800 ms | 🟢 |

### Server infrastruktura — zdravá
- Vercel cache `HIT` na všech testovaných cestách
- TTFB: `/` 160 ms, `/raperi` 211 ms, `/alba` 435 ms, `/skladby` 953 ms
- Sitemap: 423 URL, 200
- Poslední deploy: 44 dní zpět (build ~8 min)

### Tři hlavní viníci

1. **`/skladby` = 920 KB gzip HTML.** Nejbizarnější problém. Server to zvládne, prohlížeč se udusí parsováním + hydratací. → Paginace/virtualizace.

2. **LCP element je obrázek interpreta** (`dj-wich.webp`, render 189×189), ale:
   - Render Delay **5 163 ms = 61 % LCP**
   - Load Delay 1 281 ms, Load Time 1 281 ms
   - → Obrázek dorazí včas, ale **main thread je zablokovaný JS hydratací**. Není to image problém.

3. **Obrázky nejsou responsivní — 1 023 KiB zbytečných bajtů.**
   - Deezer CDN posílá `1000x1000`, renderuje se 189×189 → 89 % vyhozeno
   - `certo.webp` 175 KB, `darkside-fanatic.webp` 170 KB, `dj-fatte.webp` 98 KB (92 % nevyužito)
   - → `next/image` s `sizes`

### Vedlejší nálezy
- **GTag: 200 KB, 78 KB nevyužitých, 327 ms CPU** — ~20 % TBT. Zvážit `strategy="lazyOnload"`.
- **Chunk `1_864o2edv2p4.js`: 582 ms scriptingu** — prozkoumat obsah (pravděpodobně search/graph klient).
- `mainthread-work-breakdown`: 5,3 s celkem, z toho 2,2 s script evaluation, 2,4 s "other".

### Odhad opravy
| Krok | Čas | Dopad |
|---|---|---|
| Obrázky → `next/image` + `sizes` | 1–2 h | −1 MB, LCP −2 s |
| GTag → `lazyOnload` | 15 min | TBT −300 ms |
| `/skladby` paginace | 4–6 h | TBT −700 ms |

---

## Technické poznámky k měření

- GA4 je v projektu **pouze client-side** (`NEXT_PUBLIC_GA_ID`), žádný server-side Measurement Protocol.
- GA Data API v4 **není** nastavené (žádný service account / OAuth token).
- Data byla vytáhnuta přes interní GA web API (`/analytics/app/data/v2/*`) s přihlášenou session v izolovaném Chrome profilu (CDP port 9222).
- Measurement ID je ve Vercelu označený jako **Sensitive** → `vercel env pull` ho nevrátí.
