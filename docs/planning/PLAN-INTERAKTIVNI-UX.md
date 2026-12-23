# Plán: interaktivní UX — aby web fanoušky bavil víc

> **Datum:** 2026-11-28 · **Navazuje na:** `AUDIT-STAVU-2026-11-27.md`, `NAVRH-VYLEPSENI.md`, GA audit 27. 11.
> **Cíl:** přestavět zážitek z „encyklopedie k přečtení" na „síť k procházení" — podle toho, co reálně drží pozornost.

---

## 1. Ověřená data, na kterých to stojí

Čísla ověřená z cache (`.content-cache/`) a z kódu, ne z paměti:

| Co | Hodnota | Zdroj |
|---|---|---|
| Entity celkem | **8 366** | `entities.json` |
| — tracků | 7 151 | `entities.json` |
| — alb | 602 | `entities.json` |
| — interpretů | 278 | `entities.json` |
| — labelů / lokalit / žánrů | 93 / 47 / 116 | `entities.json` |
| Hrany v grafu | **34 794** | `graph.json` |
| Autoritativních (sitemap) | 402 z 8 366 | `indexation-state.json` |
| Průměrný SEO score | 40 | `indexation-state.json` |
| Mapa: města / vazby | 41 / 158 | `city-coords.ts` + cache |
| Síť `/sceny`: uzly | ~300–370 (všichni interpreti + top 50 alb + 20 labelů + 20 lokalit) | `src/app/sceny/page.tsx` |
| Interaktivní routy | `/mapa`, `/sceny`, `/cesta`, `/porovnat`, `/hledat`, `/zeptej-se` | `src/app/*` |

Z GA auditu (27. 11., nedá se znovu vytáhnout z tohoto prostředí — beru jako zadaná data):

| Stránka | Uživatelé / 28 d | Ø čas | Formát |
|---|--:|--:|---|
| **Rappeři** (listing) | 38 | **2:50** | přehled / procházení |
| **Mapa** | 51 | **1:00** | interaktivní |
| PTK (profil) | 88 | 45 s | text |
| Calin (profil) | 33 | 19 s | text |
| **Krimi Dawgz** (label) | **209 (30 %)** | **6 s** | text |
| Celkem | 668 uživ. / 785 relací | 48 s | — |

Doplňující fakta: **98 % nových uživatelů** (nulová retence), **79,9 % organic**, Lighthouse **48/100**, LCP **8,5 s**, total **2,7 MB**, `/skladby` **920 KB HTML**.

---

## 2. Co z dat plyne (diagnóza)

1. **Interaktivní a přehledové formáty drží pozornost 3–20× víc než textový profil.** Rappeři 2:50 a Mapa 1:00 versus profily 6–45 s. Není to náhoda — je to jiný typ úkolu: *procházet* vs. *číst*.
2. **Nejnavštěvovanější stránka je nejtenčí.** Krimi Dawgz (30 % uživatelů) = 6 s. Google posílá objem na obsah, který nic nenabízí k dalšímu kroku.
3. **Nejsilnější aktivum webu je graf (34 794 hran), ale UX ho schovává.** Interaktivní routy jsou v sekundárním menu „Víc", mini-graf je až v polovině homepage. Primární navigace vede do textových listingů.
4. **Rychlost brzdí přesně to, co funguje.** LCP 8,5 s a 2,7 MB znamenají, že i ta interaktivní plocha se načítá pomalu — což sráží právě formát, který má největší potenciál.
5. **Nulová retence.** 98 % nových. Zatím není smyčka, která by člověka zůstavila: přijde → přečte → odejde.

**Jedna věta:** web umí odpovědět, ale neumí zabavit — a přitom má na zabavení nejlepší surovinu (propojenou scénu), jen ji nevede jako hlavní zážitek.

---

## 3. Cílový model: smyčka „přijdu na entitu → ocitnu se v síti"

Dnes: `Google → entita → přečtu → odejdu`.

Cílem: `Google → entita → fakt + jedny dveře do sítě → procházím vazby → objevím další entitu → zůstanu`.

Tři principy:
- **Každá stránka je uzel, ne článek.** Text zůstává (SEO, fakta), ale nad ním je vždy viditelná cesta do sítě.
- **Síť a mapa jsou produkt, ne doplněk.** Patří do primární navigace a na homepage.
- **Procházení musí být rychlé.** Bez toho interaktivní výhoda zmizí.

---

## 4. Interaktivní plochy — návrh (prioritně)

### P0 — odblokovat a zviditelnit (nejvyšší dopad)

**4.1 Síť a mapa do primární navigace.**
Přesunout `/sceny` a `/mapa` z „Víc" do hlavního menu. Data: interaktivní formáty drží 3–20× víc; dnes jsou schované za jedním klikem navíc.

**4.2 Homepage: síť jako hrdina, ne střed stránky.**
Dnes je `NetworkCanvasMini` až za Trending sekcemi. Návrh: hned pod titulkem živý náhled sítě (nebo mapa) s jasným CTA „Prozkoumej scénu" → `/sceny`. Trending a feed zůstanou, ale jako druhá vrstva.

**4.3 Každý profil dostane „kde je v síti".**
Místo dlouhých textových seznamů „Související / Odkazují sem" dát **ego-síť** (přímé okolí uzlu) jako malý interaktivní panel s odkazem do plné sítě. Tím se textový profil (6–45 s) mění na dveře do grafu. CTA „Prozkoumej v síti scény" už je na konci — tohle ho posouvá výš a dělá z něj obsah, ne odkaz.

### P1 — nové interaktivní formáty (staví na datech)

**4.4 „Cesta mezi rappery" jako výzva.**
`/cesta` už umí nejkratší propojení (BFS). Předělat na **hru**: denní dvojice „najdi cestu mezi X a Y", počet kroků, sdílecí výsledek. Data: procházení s cílem drží pozornost a vytváří důvod se vrátit — bez nutnosti odběru (který jsme odložili).

**4.5 „Porovnat" jako rychlá karta.**
`/porovnat` umí porovnat dva rappery (žánry, styly, labely, města). Návrh: výrazné tlačítko „Porovnej s…" přímo na profilu + sdílecí karta. Data: interaktivní srovnání je lehký, okamžitý zážitek.

**4.6 Mapa jako vstup do scény.**
`/mapa` (1:00, druhá nejlepší) propojit hloub: klik na město → jeho interpreti → uzly v síti. Přidat „nejpropojenější město" a rychlé filtry. Data: funguje; jde jen o to dotáhnout tok do grafu.

**4.7 Časová osa vydání.**
602 alb s roky = přirozený explorativní formát „co vyšlo kdy". Filtr podle labelu/žánru/města, klik → album → interpret → síť.

### P2 — výkon a dolaďování

**4.8 Rychlost jako feature.**
`next/image` + `sizes` (audit: −1 MB, LCP −2 s), GTag `lazyOnload`, `/skladby` paginace (920 KB → rozumná velikost). Bez toho nové interaktivní plochy narazí na stejný strop.
**4.9 Onboarding sítě.** Krátké „jak číst síť" (jako má mapa legendu) + 3 startovní body (Praha, label, žánr).
**4.10 Share karty** pro výsledky cesty/porovnání.

---

## 5. Plán postupu (fáze)

| Fáze | Co | Proč teď | Odhad |
|---|---|---|---|
| **Fáze 0** | Výkon: obrázky `next/image`, GTag `lazyOnload`, `/skladby` paginace | Bez rychlosti nemá interaktivita smysl | 1–2 dny |
| **Fáze 1** | Síť + mapa do primární navigace; homepage se sítí jako hrdinou; ego-síť na profilu | Nejvyšší páka podle dat, malé zásahy | 3–5 dní |
| **Fáze 2** | „Cesta mezi rappery" jako denní výzva; „Porovnej s…“ na profilu | Nové důvody k interakci a návratu | 1 týden |
| **Fáze 3** | Mapa → scéna; časová osa; onboarding sítě; share karty | Dotáhnout procházení do hloubky | 1–2 týdny |
| **Průběžně** | Měření: GA eventy na „vstoupil do sítě", „prošel uzel", „dokončil cestu" | Abychom věděli, co reálně funguje | — |

**Pořadí je záměrné:** nejdřív rychlost (jinak nic nefunguje), pak zviditelnění toho, co už máme a co podle dat funguje, pak nové formáty.

---

## 6. Metriky úspěchu

- **Engagement na interaktivních plochách** (Ø čas, relace) — cíl: `/sceny` a `/mapa` nad 1:30.
- **Prolink z profilu do sítě** (nový event) — cíl: >15 % návštěv profilu.
- **Hloubka procházení** (kolik uzlů za relaci) — nový event.
- **Návratnost** — podíl vracejících se uživatelů (dnes ~2 %).
- **LCP < 2,5 s, Performance > 80.**

---

## 7. Pravidla a omezení

- **Fakta, ne AI text.** Interaktivita nesmí být výmluva k domýšlení; vše vychází z grafu a ověřených dat (`PLAN-ZDROJE-A-OVERENI.md`).
- **Scope CZ/SK rap.**
- **Pouze lokálně** — bez push/deploy bez tvého svolení.
- **Nezavádět odběr** („Hlídat tohle") — odloženo; retention řešíme zážitkem, ne e-mailem.

---

## 8. Co k tomu potřebuju od tebe

1. **Souhlas s pořadím** (Fáze 0 → 1 → 2 → 3), nebo chceš začít jinde.
2. **Rozhodnutí u Fáze 1:** má být na homepage hrdinou **síť** (`/sceny`), nebo **mapa** (`/mapa`)? Data mají obě vysoko; síť je unikátnější, mapa srozumitelnější.
3. **Discogs token** (zůstává otevřené z minule) — pro doplnění prázdných profilů, které plán zmiňuje jako „čeká na zdroj".
