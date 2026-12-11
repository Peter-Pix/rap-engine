# Backlog — audit stránek (externí analýza, 11. 12. 2026)

Výstup hloubkové analýzy (2. kolo). Řazeno od nejzávažnějších. Status se průběžně aktualizuje.

## Úroveň 1 — důvěryhodnost dat (nejdůležitější)

### 1. Faktické chyby a nekonzistence entit
- [ ] `original_release_date` zvlášť od data re-releasu (The Golden Touch 2008×2023, Chronicals of a Nomad 2020×2007, Veni Vidi Wich 2016×2017). Zdrojové pořadí: MusicBrainz > Discogs > Wikipedie > Spotify.
- [ ] Label „Indy & Wich" je dvojice, ne label. Vlastní label = Mad Drum Records (v DB chybí).
- [ ] Kolaborační alba mimo diskografii (Tetris 2012, Mezi prsty 2020, Černej kůň) — jen v „Odkazují sem".
- [ ] Dvě sady žánrů na stránce (Info: „Classic Hip-Hop", graf: 10 jiných). „Boombap" × „Boom Bap" = dva uzly. → sjednotit, max 3 primární žánry.
- [ ] Role odvozená z kreditů (DJ Wich byl „rapper" — ✅ opraveno na DJ/producent).
- [ ] Duplicitní skladby (La Rambla, Pigalle, Intro ×3) + slugy s číselnou příponou (`pigalle-52337`).
- [ ] Useknuté texty („zaplivaných kl").
- [ ] Vágní „Témata" („Legacy", „Lifestyle").

### 2. „Tvrzení z rozhovorů" = nejslabší místo
- [ ] Komolené přepisy veřejně („Ty vy, já se mě 25 let", „15 000 anvola korun").
- [ ] Uniká poznámka LLM: „(délka kariéry, bez konkrétního čísla)".
- [ ] Duplicitní věty s jiným podmětem.
- [ ] 5/28 tvrzení u DJ Wiche je o Jamesi Coleovi (jiná osoba) → subjekt = primárně u něj, u ostatních jen „zmíněn".
- [ ] 8/28 bez timestampu → odmítat tvrzení bez času.
- [ ] Finanční/zdravotní/trestní tvrzení → ruční kontrola + skóre jistoty + stav „automaticky vytěženo / ověřeno redakcí".
- [ ] Zobrazit parafrázi + timestamp; surový přepis schovat do potvrzení.

### 3. Právní a etická rizika
- [ ] „Celý přepis" cizích videí (Bbarak, THE MAG, Refresher, Real Talk) → krátké úryvky + odkaz, nebo souhlas kanálů.
- [ ] Citlivá fakta (alkohol, drogy) o lidech → GDPR + přesnost.
- [ ] Footer: chybí O projektu, Kontakt, zásady zpracování údajů, cookies.
- [ ] Proces opravy/stažení údajů + „převzít profil".

## Úroveň 2 — graf neplní slib „kdo s kým"

### 4. Počty a vazby
- [ ] 4 čísla na stránce bez definice (8 přímých, 652 vazeb, 565 odkazů, 5 podobných).
- [ ] Surové názvy vazeb v UI (`HAS_GENRE`, `RELEASED_BY`) → české popisky.
- [ ] PSH = umělec i label zároveň → oddělit propojením.
- [ ] „Česko" (lokalita) vedle Prahy; „Independent" = nejpočetnější „label" → z Independentu udělat PŘÍZNAK, ne label.
- [ ] Producentské kredity pouští pop do scény (Dara Rolins — ✅ vyřešeno filtrem).
- [ ] Rozhovory s více hosty → tagovat VŠECHNY hosty (ne jen prvního).
- [ ] Taxonomie hran: feat / produkce / člen skupiny / label / manažer / zmínka + váha + český popisek.
- [ ] Obecné uzly (žánr, země, independent) ne pro „Cestu mezi rappery".

## Úroveň 3 — orientace a použitelnost

### 5. Navigace
- [ ] Rozhovory (nejoriginálnější obsah) nejsou v hlavním menu.
- [ ] Žánry/Labely/Města jen v patičce. „Magazín" = nástroje, ne redakční obsah.
- [ ] Pojmy se míchají: „Síť" × „Mapa", „Rappeři" × „interpreti" × „umělci" → jednotný „interpret".
- [ ] Menu: 3 skupiny (Objevuj: Síť/Cesta/Porovnat · Databáze · Rozhovory).

### 6. Přeplněný profil
- [ ] Bio 3× (Souhrn, Kontext, O umělci) → jedno bio.
- [ ] Klíčová alba/tracky se opakují.
- [ ] Stovky skladeb + ~100 „Související" + 565 „Odkazují sem".
- [ ] Hlavní obrázek 3840 px → `loading=lazy` + správné `sizes`.
- [ ] Záložky: Přehled / Diskografie / Skladby / Rozhovory / Síť.

### 7. Homepage a čísla
- [ ] „1200+ entit" × „278 interpretů · 698 alb" — ✅ sjednoceno (odstraněno 1200+).
- [ ] „Přes 50 rozhovorů" × 75 — ✅ opraveno na „70".
- [ ] „Trendující" nemá metriku (patrně duplikát „Poslední přidané") → definovat, nebo přejmenovat „Nově přidané".
- [ ] „Dnes hrajem" skladby 2002 → ✅ rap filtr + vysvětlit/přejmenovat.
- [ ] „Největší databáze" — ✅ odstraněno (nepodložený superlativ).

### 8. Přehled rozhovorů
- [ ] ~20 položek má slugy místo jmen (`decky, nik-tendo`), jiná šablona bez kanálu/délky.
- [ ] „Smack" × „Smack One" = stejná osoba.
- [ ] „CA$HANOVA BULHAR" × `ca-hanova-bulhar` = duplicitní.
- [ ] Rok = datum re-uploadu, ne původního vydání.
- [ ] Clickbait názvy s vulgaritou + emoji → normalizovat „Host – téma".
- [ ] Řazení není zřejmé → filtry (host, kanál, rok) + jedna šablona.

## Úroveň 4 — pokrytí

### 9. Mezery v datech
- [ ] 107/278 interpretů má město (zbytek bez lokality).
- [ ] Ostrava jen 4 interpreti (přitom máme „rap legendu z Ostravy").
- [ ] Slovenská scéna skrytá v brandingu („Český rap", „Mapa české rapové scény") → „česko-slovenská scéna".
- [ ] Doplňit lokality z Wikidaty + rozhovorů; zobrazit „bez lokality: N".

## Úroveň 5 — technické SEO + drobnosti

### 10. SEO
- [ ] og:title/description z homepage na podstránkách → `generateMetadata` po trasách.
- [ ] `og:type` = music.song u profilu → `profile`.
- [ ] Meta keywords všude stejná (Google je ignoruje).
- [ ] OG 1024×1024 u `summary_large_image` (má být 1200×630).
- [ ] JSON-LD: MusicGroup/Person, MusicAlbum, VideoObject/Article pro rozhovory + canonical + sitemapa.

### 11. Drobnosti
- [ ] „Beta" v logu × „RapEngine v1.0".
- [ ] „⌘K" i pro Windows.
- [ ] „Cestovní horečka" řazena 08–11 pak 01–07.
- [ ] Odznak „Ověřeno" = jediný zdroj, nevysvětluje co.
- [ ] Anglické popisky vedle češtiny.

---

## Doporučené pořadí (z analýzy)
1. **Hned:** označit/stáhnout nejistá tvrzení, právní stránky, parafráze místo surových citací.
2. **Do měsíce:** dedup entit/skladeb, `original_release_date`, taxonomie hran, tagování hostů, čísla, navigace.
3. **Poté:** profil, rozhovory, lokality, metadata + JSON-LD.

## K ověření (agent se nedostal)
- „Cesta mezi rappery" — zda netrasuje přes žánr/Česko.
- „Zeptej se" — zda cituje zdroj.
- Mobilní verze + rychlost profilu s 500 skladbami.
- Profily bez rozhovorů — zda nepůsobí prázdně.

---

## Nové rozhodnutí (11.12.2026) — ruční schválení claimů

- Claimy: `status: pending` (auto) → `approved` (ručně uživatel). Web zobrazí jen approved.
- Nová kategorie `funFact` („Možná jsi nevěděl") — extrakce zajímavostí z rozhovorů, taky ručně schválená.
- Review skript `scripts/review-claims.py` pro rychlé schválení/zahození.
- Důvod: přesnost dat > kvantita; ruční schválení je jistější.

## Upřesnění (11.12.2026) — claimy v2
- Kategorie: funFact, producer, collaborator, beef, careerFact, origin/age/activeSince, quote.
- Wilder prompty (experiment, uživatel schvaluje) → klidně 20-40/rozhovor.
- Strop **40 claimů na interpreta**.
- Každý claim s timestampem (proklik + poslech + schválení).
- Status pending → approved (web zobrazí jen approved).
