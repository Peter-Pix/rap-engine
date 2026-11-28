# Návrh vylepšení — „Rapová mapa" (`/mapa`) · UX + design

> **Datum:** 2026-11-28 · **Navazuje na:** `AUDIT-STAVU-2026-11-27.md`, `NAVRH-VYLEPSENI.md`
> **Prošel jsem:** `src/app/mapa/page.tsx`, `src/app/mapa/SceneMap.tsx`, `src/lib/content/map-geometry.ts`, `city-coords.ts`, `scene-locations.ts`, tokeny v `globals.css` a data v cache.
> **Náhled před/po:** `docs/mapa-pred-po.png`

---

## Jak mapa dnes funguje

`/mapa` je **geografická SVG mapa** Česka a Slovenska (ne síťový graf — ten je na `/sceny`). Server spočítá města a počty interpretů, malý klientský komponent (`SceneMap.tsx`) kreslí obrysy zemí z Natural Earth, body měst a ovládá hover a dva přepínače. Celé je to ~13 KB SVG bez dlaždic a bez knihoven — což je dobrý, chvályhodný základ.

Reálná data: **41 měst**, **158 vazeb** (interpret → město). Rozložení je velmi špičaté: Praha 40, Bratislava 26, Brno 21, pak dlouhý chvost 1–5 (Liberec 5, Ústí 5, Ostrava 4, … a přes dvacet měst s 1–2).

Pravý panel obsahuje legendu a chipy všech měst, pod mapou je mřížka 12 karet měst. Textové alternativy tedy existují — to je správné a dobře udělané.

---

## Náhled před / po

![Před a po](docs/mapa-pred-po.png)

*Ilustrativní náhled samotného SVG (bez HTML rámečku, panelu a tlačítek). „Po" je směr, ne finální implementace.*

**Poznámka k věrnosti:** v hořejším náhledu „PŘED" vypadají názvy měst hůř, než je skutečnost v prohlížeči — ImageMagick ignoruje `paint-order`, takže kreslí černý obrys přes bílý text. V prohlížeči je halo za textem a názvy jsou čitelnější. Skutečný problém není halo, ale **hustota bodů, překryv názvů a slabý obrys země**.

---

## UX — funkční vylepšení

**1. Klik na bod na mapě nefunguje (nejdůležitější).**
Kroužky v `SceneMap.tsx` (řádky 141–163) mají `cursor-pointer` a `onMouseEnter/onMouseLeave`, ale **žádný `onClick`** a nejsou obalené v `<Link>`. Názvy mají `pointerEvents="none"`. Přitom legenda slibuje „Klikni na bod nebo název → profil města". Hlavní interakce mapy je tedy rozbitá; navigovat lze jen přes chipy vpravo a karty dole. Oprava je levná: každý bod obalit `<Link href={/lokality/${p.slug}}>` (nebo `router.push` na klik) a udělat ho focusable.

**2. Přístupnost a klávesnice.**
`<svg role="img">` je špatná role pro interaktivní mapu a body nejsou dosažitelné tabulátorem (žádný `tabIndex`, žádné klávesové ovládání). Pro klávesnici a čtečky je mapa dnes „obrázek". Doporučení: mapa jako skupina odkazů (`role="group"` s odkazy), `focus-visible` styl na bodu, Enter/Space = otevřít detail. Textová alternativa (chipy/karty) už existuje, takže stačí doplnit ovladatelnost.

**3. Dotyk.**
Na mobilu tap na bod nic neudělá — tooltip je vázaný na `onMouseEnter`, takže se nikdy neukáže, a klik chybí. Mapa je na telefonu v podstatě inertní (jen se posouvá). Doporučení: tap = přímá navigace na detail města (nejjednodušší a nejpředvídatelnější), případně první tap = zvýraznění, druhý = detail.

**4. Tooltip je odpojený od bodu.**
Tooltip je pozicovaný napevno (`absolute left-3 top-3`, řádek 194). Když najedeš na Košice vpravo dole, tooltip se ukáže vlevo nahoře. Působí to jako chyba. Doporučení: tooltip u kurzoru/bodu, nebo — lépe pro malé displeje — zobrazovat informaci o aktivním městě v pravém panelu.

**5. „Zvětšit / Zmenšit" není zoom.**
Přepínač mění jen `min-width` SVG (640 → 1400 px) uvnitř `overflow-x-auto` (řádky 99–103). Výsledkem je horizontální scroll, ne přiblížení. U mapy lidé čekají pan/zoom. Doporučení: buď poctivý zoom/pan (kolečko, pinch, tažení, tlačítka + reset), nebo tlačítko přejmenovat a řešit jinak (např. jen „zobrazit větší" na celou šířku).

**6. Mapa a seznam spolu nemluví.**
Hover na bod nezvýrazní odpovídající chip ani kartu a naopak. Chybí sdílený „aktivní" stav. Doporučení: propojit `hovered` s pravým panelem (aktivní město zvýraznit a případně scrollovat k chipu) — výrazně to zlepší orientaci.

**7. Kolize a ruční hack v názvech.**
Názvy se ukazují jen pro top 12 (`labeledIds`), zbytek jen na hover. Umístění je `x + r + 5`, bez jakékoli detekce kolizí — a v kódu je ruční výjimka `p.id === "location_trnava" ? 26 : 5` (řádek 167), která dokazuje, že se názvy překrývají. Doporučení: chytré umístění podle kvadrantu (západní města popisek vpravo, východní vlevo), případně leader line; nebo popisky jen pro top N s garantovaným volným místem.

**8. Vysvětlení dat a prázdný stav.**
Číslo „158 vazeb" není pro nového návštěvníka srozumitelné (je to počet interpretů přiřazených k městům). Legenda to částečně říká, ale copy by šlo zpřesnit. Zároveň chybí prázdný stav pro případ, že by některé město mělo 0 interpretů (dnes se to neděje, ale kód to připouští).

**9. Mobilní šířka.**
Mapa má `min-w-[640px]` a horizontální scroll s nápovědou „← posuň mapu →". Funguje to, ale je to kompromis. Zvážit responzivní fit (menší body a popisky na malých displejích) nebo pinch-zoom.

**10. Drobnost v datech.**
Počet se počítá jako `ORIGINATES_FROM` **nebo** `RELATED_TO` na lokalitu (`page.tsx`, řádky 37–42). Dnes `RELATED_TO` na lokalitu nemá žádný interpret, takže je to mrtvá větev (součet je stejných 158). Buď ji odstranit, nebo zdokumentovat, proč tam je — `scene-locations.ts` říká, že město scény = `ORIGINATES_FROM`.

---

## Design — vizuální vylepšení

**1. Země nemá hmotu.**
Výplň `rgba(255,255,255,0.03)` je na tmavém pozadí téměř neviditelná a obrys má jen zlatou 0.35. Země pak čte jako tenká drátěná linka a mapa působí prázdně a nedokončeně. Návrh: jemná výplň (kolem 0.06–0.08), tenký ale zřetelný obrys a případně velmi jemný gradient. (Viz „PO".)

**2. Glow halos dělají z mapy mlhu.**
Každý bod s interprety má halo o poloměru `r * 1.8` se zlatou 0.35. U velkých měst to je obrovská měkká skvrna, která překrývá sousedy a splývá v béžovou mlhu. Návrh: halo jen pro top 3–5 měst a slabší (0.15–0.2), nebo halo nahradit tenkým prstencem.

**3. Velikostní škála je moc roztažená.**
`radiusFor` dává Praze r ≈ 29 (s glow ≈ 52) a městu s jedním interpretem r ≈ 9,6. Rozdíl je velký a dlouhý chvost malých měst se slévá. Návrh: menší rozsah (např. 4–24) a jemnější škála, aby i malá města byla čitelná a Praha nedominovala.

**4. Chybí barevná hierarchie.**
Všechno je stejná zlatá `#c8962e` — obrys, body i odkazy. Návrh: tři úrovně. Top 3 města plná zlatá + prstenec, střední města zlatá s nižší opacitou, malá města jemnější. Vznikne čitelná hierarchie „centra vs. zbytek".

**5. Názvy jako „samolepky".**
Bílý text s černým obrysem (stroke 4–5) působí jako nalepené samolepky a v hustých oblastech se překrývá. Návrh: tmavá poloprůhledná pilulka pod textem (jak v náhledu „PO") nebo jen tenký 2–3px halo; konzistentní odsazení a zarovnání.

**6. Typografie popisků.**
Popisky měst jsou `ui-monospace` ve velikosti 22 v 1000px viewBoxu, zatímco zbytek webu jede system sans. Mono není špatně (dodává technický nádech), ale pokud zůstane, držme ho konzistentně (např. mono jen pro čísla a názvy měst sansem). Případně zmenšit a ztučnit.

**7. Legenda nemá velikostní referenci.**
„nejvíce: 40× · nejméně: 1×" je číslo bez vizuální škály. Návrh: tři referenční kroužky (např. 1, 10, 40) s popisky — uživatel hned pochopí, co velikost znamená.

**8. Duplikace seznamu měst.**
Pravý panel vypisuje „Všechna města (41)" jako chipy a pod mapou je mřížka 12 karet měst s popisem. Obojí je seznam měst. Návrh: rozlišit role — panel = rychlá navigace (top 15 + „zobrazit vše"), karty = obsahové náhledy s popisem a počtem. Nebo jednu z vrstev zrušit.

**9. Barevný akcent a pozadí.**
Zlatá `#c8962e` je jediný akcent webu — v mapě by měla nést význam (velikost/centrum), ne dekoraci. Pozadí mapy `bg-black/20` je v pořádku; po zvýraznění výplně země bude mapa působit plněji.

---

## Prioritizace

| Priorita | Vylepšení | Dopad | Náročnost |
|---|---|---|---|
| **P0** | Klik na bod → detail města | 🔴 zásadní (rozbitá hlavní interakce) | ~1 h |
| **P0** | Přístupnost + dotyk (focus, tap, role) | 🔴 vysoký | ~2 h |
| **P1** | Tooltip u bodu / v panelu | 🟠 střední | ~1 h |
| **P1** | Vizuální hierarchie: výplň země, méně glow, menší škála | 🟠 střední | ~2–3 h |
| **P1** | Velikostní legenda + propojení mapa ↔ seznam | 🟠 střední | ~2 h |
| **P2** | Chytré umístění popisků (kvadranty / leader lines) | 🟡 nižší | ~půl dne |
| **P2** | Poctivý pan/zoom nebo přejmenování tlačítka | 🟡 nižší | ~půl dne |
| **P2** | Responzivní fit na mobilu | 🟡 nižší | ~půl dne |
| **P3** | Sloučení/rozlišení duplicitních seznamů, copy | 🟢 nízký | ~1–2 h |

---

## Co jsem nechal být

`/sceny` (síťový graf přes `NetworkCanvas`) a mini-graf na homepage jsou samostatná vizualizace, ne „mapa". Pokud chceš, projdu je stejně důkladně — u grafu bude hlavní otázka výkon (d3-force, 1000 řádků komponenty) a čitelnost při stovkách uzlů.
