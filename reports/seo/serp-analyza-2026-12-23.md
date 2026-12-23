# SERP analýza — jak vypadá konkurence na dotazech, které pro nás mají cenu

**Datum:** 23. 12. 2026
**Metoda:** ruční průchod reálných dotazů (Brave index, cs/CZ), ne odhad. Cíl: zjistit, kdo na daných dotazech vyhrává, jaké má titulky a kde je díra, kterou umíme vyplnit **existujícími** daty.

---

## 1. Kdo co vlastní

| Typ dotazu | Kdo vyhrává | Příklad titulku |
|---|---|---|
| `X rapper` (hlavičkový) | Wikipedie | „Calin – Wikipedie“ |
| `X alba / diskografie` | streamy + Genius | „Calin Albums and Discography“ (Genius) |
| `X koncerty / vstupenky` | prodejci vstupenek | „Calin - Upcoming concerts 2026 - GoOut“ |
| `kdo je X` | bulvár + TV | „Kdo je PTK? Kluk z Chebu nechtěl chodit do práce od sedmi do tří…“ (Expres) |
| `X recenze alba` | hudební magazíny | „Calin znovu zlomí rekordy. Album Bieber Fever je současný pop bez podbízení“ (Headliner) |
| `čeští rappeři seznam` | Wikipedie + content farms | „Seznam hiphopových tvůrců – Wikipedie“ |
| `české rapové labely` | **4rap.cz** | „4rap.cz — Mapa české rapové scény“ |

## 2. Kde stojíme my (reálné pozice z dotazů)

| Dotaz | Naše pozice | Co Google ukazuje z naší stránky |
|---|---|---|
| `čeští rappeři seznam` | **#5** `/raperi` | „Marko Elefteriadis — zakladatel Detektor Records, rapper řecko-slovenského původu…“ |
| `Kali rapper Slovensko` | **#6** `/raperi/kali` | „Slovenský rapper a zpěvák z Bratislavy-Petržalky. Jeden z nejposlouchanějších…“ |
| `PTK rapper Cheb` | **#10** `/raperi/ptk` | „Patrik Aišman · Cheb, Česko · Iced Out Gang · Od 2013 · Info: Jméno: Patrik Aišman · Původ: Cheb, Česko“ |
| `české rapové labely…` | **#1–2** `/labely`, `/lokality/cesko` | „Milion+ Entertainment je české hip-hopové vydavatelství založené v roce 2015 v Pardubicích.“ |
| `Calin rapper` | **mimo top 10** | — |
| `Calin alba diskografie` | **mimo top 10** | — |
| `kdo je Calin…` | **mimo top 10** | — |

**Závěr:** vyhráváme tam, kde máme strukturu (labely, lokality, seznamy). Prohráváme na hlavičkových dotazech jednotlivců — a to i přesto, že Calin má 23 834 zobrazení (pozice 8,4). To je přesně ten rozpor: **rankujeme, ale nekliká se.**

## 3. Proč se nekliká — náš vlastní snippet

Tohle je nejcennější nález celé analýzy. Google z našich stránek vytahuje:

- `/raperi/ptk` → `Patrik Aišman · Cheb, Česko · Iced Out Gang · Od 2013 · Info: Jméno: Patrik Aišman · Původ: Cheb, Česko`
  Datový výpis, navíc zduplikovaný. Nikdo na to neklikne.
- `/raperi/kali` → `Slovenský rapper a zpěvák z Bratislavy-Petržalky. Jeden z nejposlouchanějších slovenských rapperů.`
  Přesně ta věta, kterou nechceme. Nula informace.
- `/raperi` → `Marko Elefteriadis — zakladatel Detektor Records, rapper řecko-slovenského původu. Téměř dvě dekády konzistentního výkonu.`
  **Tohle funguje.** Google si sám vybral kontext (`note`), ne popis.

**Praktický důsledek:** nová hero fakta a hák nejsou kosmetika. Jsou to jediné texty, které Google z profilu reálně cituje. Když je nahradí konkrétní fakt a nosná věta, mění se tím SERP snippet, ne jen stránka.

## 4. Jak vypadají titulky, které vyhrávají

Vzorec, který se opakuje napříč médii: **konkrétní jméno nebo číslo napřed, obecná teze potom.** Nikdy naopak.

| Titulek | Vzorec |
|---|---|
| „Kdo je PTK? Kluk z Chebu nechtěl chodit do práce od sedmi do tří, dnes vyprodává tři O2 arény najednou“ | otázka + obrat + číslo |
| „Zaplatím milion za klid. Calin a Viktor Sheen představili naživo svá alter ega“ | citát + kontext |
| „5 událostí, které otřásly českým rapem v roce 2026: Vězení, návrat legend, rapová válka, vyprodáné arény i fiasko Hip Hop Kempu“ | číslo + výčet + drama |
| „V hnízdě už není dost místa. Český rap uprostřed generační výměny“ | obraz + teze |
| „Calin znovu zlomí rekordy. Album Bieber Fever je současný pop bez podbízení“ | rekord + hodnocení |

To je i důvod, proč funguje hák typu „Roadtrip s Viktorem Sheenem (2023) = nejprodávanější česká deska roku" a nefunguje „dělá melodický rap".

## 5. Kde je konkurence slabá

**Content farms.** Článek „Nejznámější rappeři CZ: Kdo hýbe českou hip hopovou scénou?" běží identicky na `aloisnebel.cz`, `kinomol.cz`, `katalogfotoaparatu.cz` a `fryyfest.cz`. Čtyři domény, jeden text, žádná data. Porazitelné strukturovaným obsahem.

**Formát, který už někdo testuje:** `czech-profile.cz` staví titulky jako „Calin: věk 29 let, vlastním jménem Călin Panfili, rapper z Brna s moldavskými kořeny, autor hitů Hannah Montana, Safír a Pistácie". To je přesně kombinace věk + jméno + hity, kterou jsme právě zavedli do hero. Není to náhoda — funguje to.

## 6. Kde máme díru, kterou umíme vyplnit bez jediného nového faktu

1. **Vztahy a spolupráce.** `Až na měsíc` (Sheen × Calin × Hasan × Tendo, 2019) je hledaná věc a my máme hranu v grafu. Dotazy typu „s kým spolupracoval X" nikdo strukturovaně neřeší.
2. **Labely.** Už vyhráváme, ale jen titulkem. Katalogová čísla, počty releasů a roster z Discogs nejsou v hero.
3. **Lokality.** `/lokality/cesko` rankuje #1 na „české rapové labely". Mapa scény je naše nejsilnější zbraň a je nedoceněná.
4. **Diskografie.** Tady prohráváme s Geniem a Spotify, protože oni mají datumy vydání. My je máme taky (u alb), jen ne v přehledu, který by Google citoval.

## 7. Co z toho plyne pro další práci

- Nejdřív **snippet**, potom všechno ostatní. Pokud se v SERPu nezmění text, změna nemá efekt.
- Další experimenty cílit na stránky, které **už rankují do top 10** a mají vysoké imprese — tam je návratnost okamžitá.
- Hlavičkové dotazy jednotlivců nevyhraje profil bez autority. Vyhraje je **kombinace faktů a háku** + interní prolinkování z labelek a lokalit, které už rankují.
- Nepřidávat entity. Přidávat **strukturu** k existujícím.

---

*Podklady: `reports/seo/gsc-pages.json` (1 000 URL, 1,19 % CTR), `reports/seo/gsc-summary.md`.*
