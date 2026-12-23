# Co z 4rap.cz reálně vidí vyhledávače, AI agenti a lidi

**Metoda:** skutečné fetche s různými User-Agent hlavičkami, rozbor HTML, JSON-LD,
robots.txt a sitemap. Ne odhad — všechna čísla níž jsou změřená 23. 12. 2026.

---

## 0. Společný základ: jedno HTML pro všechny

Googlebot, SeznamBot, bingbot, GPTBot i ClaudeBot dostanou **naprosto stejnou
stránku** (255 617 B, stejný titulek, shodný bajt na bajt). Žádné cloaking, žádné
rozdíly podle UA — což je správně a je to i bezpečné.

Co je uvnitř `/raperi/calin`:

| Metrika | Hodnota |
|---|---:|
| HTML celkem | 255 617 B |
| Z toho JavaScript | **158 801 B (62,1 %)** |
| Čistý text | 11 779 znaků |
| **Poměr text/HTML** | **4,6 %** |
| Odkazů `<a>` | 365 |
| Obrázků | 4 |
| `<details>` (sbalené sekce) | 9 |
| JSON-LD bloky | 2 (`MusicGroup`, `BreadcrumbList`) |

Pro srovnání: `/raperi` (rozcestník) 285 kB / 3,4 % textu / **502 odkazů**,
`/skladby/calin-pistacie` 62 kB / 2,7 % textu.

**První věc, kterou musíš vědět:** skoro dvě třetiny stránky nejsou obsah, ale
React Server Components payload. Obsah je v HTML **dvakrát** — jednou jako DOM,
podruhé jako serializovaná data pro hydrataci.

---

## 1. Pohled vyhledávačů

### Google

**Co dostane:** kompletní server-rendered HTML. Nečeká na JS.

**Co vidí z obsahu:** všechno, včetně sbalených sekcí — v HTML jsou nadpisy
`Kredity`, `Diskografie`, `Rozhovory`, `Podobní`… i jejich obsah, jen složený
v `<details>`. Obsah z `<details>` se indexuje.

**Kde je problém:**

1. **JSON-LD neodpovídá realitě.** Na Calinově profilu je:
   ```json
   { "@type": "MusicGroup",
     "description": "Rapper z Brna, známý melodickým trapem a emotivními texty o lásce.",
     "member": [{ "@type": "Person", "@id": ".../raperi/dorian" }],
     "foundingLocation": [...] }
   ```
   - Calin je **sólový interpret**, ne kapela → `MusicGroup` je špatný typ.
     Pro rappera má být `Person` (s `birthDate`, `homeLocation`, `sameAs`).
   - `member: Dorian` říká Googlu, že Calin je členem Doriana. To je **fakticky
     špatně** a vzniklo to z mapování vazby `RELATED_ARTIST` na `member`.
   - `description` v JSON-LD je **starý generický popis**, zatímco meta
     description už je nový a konkrétní. Dvě různé věty o téže stránce.
2. **Sitemap pokrývá 500 URL z ~12 800.** Složení: 139 rapperů, 120 alb,
   74 rozhovorů, 58 skladeb, 42 žánrů, 31 labelů, 14 lokalit, 8 producentů.
   Zbytek se objevuje jen přes interní odkazy.
3. **Rozcestníky nemají žádná strukturovaná data** (`/raperi`: 0 JSON-LD).
   Přitom `ItemList` je přesně to, z čeho Google staví karusely a chápe seznamy.

### Seznam

- `SeznamBot` v `robots.txt` **není blokovaný** → dostane plné HTML.
- Seznam neumí (nebo jen částečně) moderní strukturovaná data; rozhoduje u něj
  **titulek, popis a české texty**. Tady jsme na tom dobře — nové titulky jsou
  konkrétní a česky.
- **Nemáme IndexNow** (`/indexnow.txt` → 404), takže Seznam ani Bing nedostanou
  rychlý ping po změně. Musí čekat na crawl.

### Bing

- `bingbot` dostane plné HTML, sitemap čte.
- Chybí **IndexNow** — Bing je jeho hlavní propagátor. Bez klíče se o nových
  stránkách dozví později.
- Bing je zdrojem pro DuckDuckGo, takže to platí i pro něj.

### Ostatní

- **Yandex, Baidu, DuckDuckGo** — přes Bing/ vlastní index. Bez zvláštních
  požadavků, jen IndexNow a sitemap.
- **404 stránky vrací 8,7 kB** custom HTML — funkčně správně, ale zbytečně těžké.

---

## 2. Pohled AI agentů

### Kdo projde a kdo ne (z `robots.txt`)

| Agent | Stav | Co to znamená |
|---|---|---|
| `GPTBot` (OpenAI, trénink) | **projde** | ChatGPT o nás může vědět |
| `ClaudeBot` (Anthropic) | **projde** | Claude ano |
| `PerplexityBot` | **projde** | Perplexity ano |
| `Google-Extended` | **blokováno** | Gemini se z nás neučí |
| `CCBot` (Common Crawl) | **blokováno** | open-source modely nás nevidí |
| `Bytespider` (TikTok) | blokováno | |
| `Amazonbot` | blokováno | Alexa / Amazon AI ne |
| `FacebookBot`, `meta-externalagent` | blokováno | Meta AI ne |
| `ImagesiftBot`, `Omgili`, `Diffbot`, `Barkrowler`, `PetalBot` | blokováno | |

**Praktický důsledek:** ChatGPT, Claude a Perplexity — tedy ti, kteří reálně
citují a posílají návštěvnost — **projdou**. Blokace se týká tréninku a
datasetů. To je rozumný kompromis, ale je to vědomé rozhodnutí, ne náhoda.

### Co z toho agent vytáhne

Text extrahovaný ze stránky začíná takhle:

> Calin – rapper z Brna, alba, písničky a spolupráce | 4rap.cz · 4RAP Beta Síť
> Mapa Rappeři Alba Skladby Objevuj Zeptej se Experiment ⌘K · **Calin · Věk 29 let
> · Narozen 11. 8. 1997 · Odkud Kišiněv, Moldavsko → Brno · Na scéně od 2016 ·
> Label Rychlí kluci / Warner Music · Vlastním jménem Călin Panfili** ·
> **Roadtrip s Viktorem Sheenem (2023) = nejprodávanější česká deska roku.**

To je dobrá zpráva: hero fakta a hák jsou hned na začátku textu, takže je agent
nemusí hledat. Ale:

- **62 % bajtů je balast**, který musí parser zahodit. Kdo nestrhne `<script>`,
  dostane 255 kB místo 12 kB textu.
- **365 odkazů** v textu = šum pro extrakci.
- **`llms.txt` neexistuje** (404). Přitom je to nejlevnější způsob, jak dát
  agentům mapu: „tenhle web má 587 interpretů, 1 007 alb, 12 284 skladeb,
  tady jsou kanonické URL".
- **Žádná stránka nenabízí čistou textovou variantu** ani JSON endpoint, který
  by agent mohl vzít místo parsování HTML.

---

## 3. Pohled člověka

### Co vidí bez scrollování

1. Hero fotka + jméno
2. **Pět faktů**: 29 let · 11. 8. 1997 · Kišiněv, Moldavsko → Brno · 2016 · Rychlí kluci
3. **Hák**: „Roadtrip s Viktorem Sheenem (2023) = nejprodávanější česká deska roku."
4. Kontext profilu
5. Mini-mapa: Bloodflow, Voodoo808, Ego, Annet X, Decky, Ben Cristovao, CASHANOVA BULHAR, Dorian

To je přesně to, co chtěl — konkrétno do tří vteřin.

### Co vidí dál

Po hero přichází text profilu (O rapperovi, Kariéra, Styl, Scéna), klíčová alba,
klíčové tracky, a pak **9 sbalených sekcí** s náhledy (Kredity · 208 skladeb,
Odkazují sem · 209 odkazů). Tady je stránka najednou čitelná.

### Kde to drhne

- **502 odkazů na rozcestníku** `/raperi` — to je pro člověka i pro robota moc.
- **255 kB HTML / 158 kB JS** na mobilu. Hero fotka + hydratace = pomalý start.
- Sekce „Odkazují sem" má pořád 209 odkazů, jen složených. Pro člověka OK,
  pro crawler dalších 209 hran.

---

## 4. Kde se „co máme" rozešlo s „co vidí oni"

| My máme | Oni vidí | Kde |
|---|---|---|
| Nový konkrétní popis Calina | Starý generický popis v JSON-LD | `description` v `MusicGroup` |
| Calin = sólový rapper | `MusicGroup` (kapela) | `@type` |
| Calin × Dorian = příbuzní interpreti | „Calin je člen Doriana" | `member` |
| 12 800 indexovatelných stránek | 500 URL v sitemapě | `sitemap.xml` |
| Rozcestník s 587 rappery | Žádná strukturovaná data | `/raperi` bez JSON-LD |
| Nová stránka po deployi | Bing/Seznam se to dozví za dny | chybí IndexNow |
| Bohatý profil pro AI | 255 kB, z toho 158 kB balast | RSC payload |

---

## 5. Co s tím (v pořadí podle poměru přínos/riziko)

1. **Opravit JSON-LD u interpreta** — `Person` místo `MusicGroup`, pryč `member`
   z `RELATED_ARTIST`, doplnit `birthDate`, `homeLocation`, `sameAs` (máme
   `sourceUrls`), `description` brát z override. *Nejvyšší přínos, nízké riziko.*
2. **`llms.txt`** — statický soubor s mapou datasetu a kanonickými URL. Půl hodiny
   práce, pomáhá Claude/ChatGPT/Perplexity.
3. **`ItemList` na rozcestníky** — `/raperi`, `/labely`, `/zanry`, `/lokality`.
4. **IndexNow klíč + ping** — Bing a Seznam se o změnách dozví hned.
5. **Rozšířit sitemap** na všechny indexovatelné stránky (ne 12 tisíc thin tracků,
   ale ~1 500–2 000 plnohodnotných), nebo na sitemap index.
6. **Zvážit odblokování `CCBot`/`Google-Extended`** — je to obchodní rozhodnutí:
   blokace brání tréninku, ale vyřazuje nás z odpovědí postavených na Common Crawlu.
7. **Zmenšit RSC payload** — architektoničtější, až po všem ostatním.
