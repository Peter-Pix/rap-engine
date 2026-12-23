# Návrh: jak zpřehlednit bohaté profily interpretů

**Stav:** návrh k rozhodnutí, nic z toho není implementované.
**Datum:** 23. 12. 2026

---

## 1. Proč to řešit — změřený stav

Bohatý profil není pocit, je to měřitelná věc:

| Profil | HTML | Interních odkazů | Slov | Pojmenovaných sekcí |
|---|---:|---:|---:|---:|
| Calin | 283 kB | 378 | ~7 100 | 14 |
| Ektor | 316 kB | 441 | ~8 035 | 14 |
| Nik Tendo | 350 kB | 485 | ~9 098 | 14 |

Člověk, který přijde z Googlu na „kdo je Nik Tendo“, dostane **9 tisíc slov a 485 odkazů**
v jednom sloupci. To není bohatství, to je skladiště. A čte se to tak.

**Kolik profilů je „bohatých“:**

| Práh (zpětné vazby) | Profilů |
|---|---:|
| ≥ 50 | 117 |
| ≥ 100 | 66 |
| ≥ 150 | 43 |
| ≥ 200 | 22 |

Z 587 interpretů jich problém má ~66 vážně. To je dobrá zpráva: **dá se to řešit
na hrstce stránek, ne na celém webu.**

---

## 2. Co dnes kde je

Pořadí sekcí na profilu (všechny v jednom sloupci, bez výjimky):

```
Profil → V rozhovoru → Kredity → Diskografie → Rozhovory → Podobní →
Související → Tvrzení → Zmíněn v rozhovoru → Odkazují sem → Info →
Zdroje → Žánry → Témata
```

Existuje `EntityJumpNav` — sticky lišta s chipy, která po načtení naskenuje
`[data-jump-section]` a umí na sekci odscrollovat. **Ta myšlenka je správná,
ale je to jen navigace.** Zkracuje cestu, ne množství.

---

## 3. Princip, na kterém se dá shodnout

Profil se rozdělí na tři vrstvy podle toho, **co člověk přišel zjistit**, ne podle
toho, jak jsou data poskládaná v katalogu.

### Vrstva 1 — vždy vidět, bez kliknutí

To, kvůli čemu člověk přišel:

- jméno, věk, datum narození, odkud, od kdy, label *(už hotové — hero fakta)*
- **hák** — jedna nosná věta *(už hotové)*
- 2–3 věty kontextu
- **kdo mu dělá hudbu a s kým spolupracuje** *(vážené vazby — už hotové)*
- 3 klíčová alba s rokem
- u labelu roster *(už hotové)*

### Vrstva 2 — rozbalitelné, ale hned pod rukou

- Diskografie (celá)
- Kredity
- Rozhovory
- Žánry a témata

### Vrstva 3 — skryté, dostupné na klik

- Podobní interpreti
- Odkazují sem
- Tvrzení a zdroje

**Pravidlo:** vrstva 1 nikdy není skrytá. Vrstvy 2 a 3 jsou pořád v DOM.

---

## 4. Tři technické varianty

### A) Nativní `<details>` / `<summary>`

Bez JS. Obsah je v HTML, jen složený. Prohlížeč to umí sám, klávesnice i čtečky taky.

- **Pro Google:** obsah z `<details>` se indexuje, není to skrytý text. Riziko je
  malé a dobře známé.
- **Riziko:** nic zásadního. Snad jen to, že zavřené `<details>` nemá takovou
  vizuální váhu jako otevřený text.
- **Náklady:** nejnižší. Komponenta + prohození sekcí.

### B) Sticky přepínač + skrývání sekcí (JS)

Lišta „Profil / Diskografie / Kredity / Vazby“ nahoře, která přepíná, co je vidět.

- **Pro Google:** obsah zůstává v DOM, jen dostane `hidden`. Indexuje se.
- **Riziko:** větší — přepínání bez reloadu mění obsah, což je pro robota šum.
  Hůř se to testuje a snadno se rozbije deep-link (`#diskografie`).
- **Náklady:** střední. Potřebuje stav, URL sync, a11y.

### C) Boční záložky s „růžkem“, které vyjedou

Vizuálně nejzajímavější, UX nejrizikovější.

- **Pro Google:** obsah v DOM být může, ale `transform`/`display:none` řešení
  už jsou na hraně a špatně se ověřují.
- **Riziko:** nejvyšší — CLS, mobilní ovládání, klávesnice, čtečky. Přesně to,
  co nechceme řešit na 66 stránkách.
- **Náklady:** vysoké.

### Doporučení

**A jako základ + vylepšený `EntityJumpNav` jako „obsah" nad stránkou.**

Tedy: žádné boční šuplíky. Místo toho nativní accordion a sticky lišta, která
umí nejen odscrollovat, ale i **rozbalit** příslušnou sekci. Klik na „Diskografie"
= otevře se a odscrolluje. Nic se neschovává za JS, co by robot nemusel spustit.

Varianta C se dá později zkusit **jen na desktopu a jen na 3 stránkách** jako
samostatný experiment. Ne jako základ.

---

## 5. Jak to udělat, aby se nic nerozbilo

Tohle je jádro zadání — „aby to bylo vidět pro Google, ale nebylo to matoucí".

1. **Nic se nemaže, jen seskupuje.** Žádná sekce nezmizí, jen se přesune
   do vrstvy 2 nebo 3.
2. **Kontrola počtu odkazů.** Před změnou se uloží snapshot: kolik interních
   odkazů má každá stránka. Po změně musí být **stejný nebo vyšší počet**.
   Když číslo klesne, něco se ztratilo — build spadne.
3. **URL ani kotvy se nemění.** `/raperi/calin#diskografie` musí dál fungovat.
   Když hash míří na zavřenou sekci, automaticky se otevře (pár řádků JS,
   a bez JS to funguje taky, protože kotva cíl najde i zavřený).
4. **Vrstva 1 se nikdy neschovává**, ani na mobilu.
5. **Pilot na jedné stránce** (Calin) za přepínačem, vizuální kontrola
   na desktopu i mobilu, klávesnicí, a pak teprve rollout.
6. **Rollout po skupinách**: nejdřív 10 nejbohatších, pak zbytek s ≥100 vazbami.
7. **Měření před/po**: CTR z GSC, scroll depth a engaged sessions z GA4,
   Core Web Vitals (hlavně CLS a INP).

---

## 6. Co bych nechal být

- **Nesahat na stránky, které fungují.** Stejná logika jako u metadat: Forest Blunt,
  Dokkeytino a spol. jsou kontrolní skupina.
- **Nezavádět vyhledávání v profilu.** To je jiná nemoc.
- **Nedělat taby, které mění URL.** Zbytečné riziko pro SEO.

---

## 7. Fáze a odhad

| Fáze | Co | Odhad |
|---|---|---|
| 0 | Snapshot počtu odkazů a sekcí (baseline pro kontrolu regresí) | 1 h |
| 1 | Komponenta `<CollapsibleSection>` + přepis vrstvy 1 na Calinovi za přepínačem | 3–4 h |
| 2 | Vizuální a a11y kontrola (desktop, mobil, klávesnice, čtečka) | 2 h |
| 3 | Vylepšení `EntityJumpNav` — klik rozbalí i odscrolluje | 2 h |
| 4 | Rollout na 10 nejbohatších profilů | 1 h + build |
| 5 | Měření 3–4 týdny, pak rozhodnutí o zbytku (56 profilů) | — |
| 6 | Volitelně: desktopový „šuplík" jako samostatný experiment na 3 stránkách | 4 h |

Celkem do rozhodnutí: **~1 den práce** a jedno měřicí období.

---

## 8. Rozhodnutí (23. 12. 2026)

1. **U profilů, kde není co skrývat, necháme otevřeno.** → `isRichProfile` =
   ≥100 přímých vazeb nebo >2 500 znaků textu. Jen tam se sekce schovávají.
2. **Náhledy s čísly ano.** → „Kredity · 208 skladeb", „Odkazují sem · 209 odkazů",
   „Žánry · 9 stylů".
3. **Stav si nepamatujeme.** → žádné localStorage, žádný kód navíc.

## 9. Co je hotové (fáze 0–3, commit `f814faa0e`)

- `CollapsibleSection` na nativním `<details>` — obsah je vždy v DOM.
- Sbaleno: **Kredity, Rozhovory, Podobní, Související, Odkazují sem, Žánry, Témata**.
- Vždy otevřeno: hero fakta, hák, kontext, profilový text, diskografie, klíčová alba
  a tracky, info.
- **Pojistka na odkazy:** zbytek skupiny v „Odkazují sem" se schová do vnořeného
  `<details>` („+117 dalších"), takže **odkazy zůstávají v DOM**. Změřeno:
  `/raperi/calin` má lokálně **360** interních odkazů vs **239** v produkci —
  žádný se neztratil, naopak přibyly.
- `EntityJumpNav` u kliknutí sekci **rozbalí** a odscrolluje; deep-link
  `#kredity` rozbalí taky (i po `hashchange`).
- 197/197 testů, `tsc` čistý.

Zbývá ověřit na produkci po deployi a vizuálně zkontrolovat mobil.

## 10. Otevřené otázky k rozhodnutí

1. Má být vrstva 2 **zavřená** nebo **otevřená** u profilů, které mají málo obsahu?
   (Moje intuice: u chudých profilů nechat otevřeno — není co skrývat.)
2. Chceš vidět **náhledy obsahu** u zavřených sekcí („Diskografie — 34 releasů,
   16 alb")? Podle mě ano, číslo je důvod kliknout.
3. Má se accordion **pamatovat** mezi návštěvami (localStorage)? Spíš ne —
   víc kódu, málo užitku.
