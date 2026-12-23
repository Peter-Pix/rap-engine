# Plán: oprava strukturovaných dat (JSON-LD)

**Datum:** 23. 12. 2026
**Cíl:** aby JSON-LD na stránkách neříkal o interpretech nepravdivé věci.
**Rozsah:** jeden soubor (`src/lib/seo/schema-org.ts`) + testy. Nic jiného.

---

## 1. Ověření: je to opravdu chyba?

Nejdřív důkaz, ne dojem. Kontrola proběhla ve **zdrojovém kódu** i v **živém HTML**.

| # | Co JSON-LD tvrdí | Jak je to doopravdy | Verdikt |
|---|---|---|---|
| A | `"@type": "MusicGroup"` u Calina | Calin je sólový interpret (`occupation: ["rapper"]`), ne kapela | **CHYBA** — kód má typ natvrdo pro všechny artisty |
| B | `"member": [{"@type":"Person","@id":".../raperi/dorian"}]` | Vzniká z vazby `RELATED_TO`, což je „příbuzný", ne „člen". Tvrdí, že Calin je členem Doriana | **CHYBA** — nepravdivé tvrzení o vztahu |
| C | `"foundingLocation"` u sólového interpreta | `foundingLocation` je vlastnost kapely/organizace | **CHYBA** — nesmysl u osoby |
| D | `"description": "Rapper z Brna, známý melodickým trapem…"` | Meta description už je nový a konkrétní; JSON-LD zůstal u starého genericu | **CHYBA** — dvě různé věty o téže stránce |
| E | `recordLabel` se bere z `SIGNED_TO` | Artisti mají vazbu `RELEASED_BY`, `SIGNED_TO` nemá nikdo → vlastnost se nikdy nevykreslí | **MEZERA**, ne lež — jen se nevyužívá data, která máme |
| F | `sameAs` se bere z `profile.sources` | Artisti mají zdroje v `extraMeta.sourceUrls`, `profile` je prázdný → `sameAs` chybí | **MEZERA** — nepravdivé to není, jen chybí |

Opravovat se budou **A–D** (nepravdivé údaje). E a F jsou vylepšení, která
patří do stejného zásahu, protože jde o stejný soubor — ale jsou označená jako
„doplnění", ne „oprava".

**Co chyba NENÍ:** `PSH` s `MusicGroup` je správně — to je skutečně skupina.
Dokazuje to, že oprava musí typ rozlišovat podle dat, ne plošně.

---

## 2. Cílová podoba

### Sólový interpret (`occupation` neobsahuje skupina/kolektiv/crew)

```json
{ "@context": "https://schema.org",
  "@type": "Person",
  "@id": "https://4rap.cz/raperi/calin",
  "name": "Calin",
  "url": "https://4rap.cz/raperi/calin",
  "description": "Calin (Călin Panfili), nar. 1997 v Kišiněvě…",
  "image": "…/calin.webp",
  "birthDate": "1997-08-11",
  "jobTitle": "rapper",
  "homeLocation": [{ "@id": "https://4rap.cz/lokality/brno" }],
  "sameAs": ["https://www.discogs.com/artist/3578666", "…"],
  "knowsAbout": ["melodic", "emotional", "…"] }
```

### Skupina (PSH, Haha Crew…)

```json
{ "@type": "MusicGroup", … "foundingLocation": […], "genre": […], "sameAs": […] }
```

**`member` se ruší u obou.** V datech není vazba „člen", takže jakýkoli seznam
členů by byl vymyšlený. Prázdno je lepší než lež.

---

## 3. Striktní limity

1. **Jeden soubor.** `src/lib/seo/schema-org.ts`. Plus testy. Žádná změna obsahu
   (`content/**`), žádná změna komponent, žádná změna vizuálu.
2. **Žádná nová fakta.** Všechna pole se plní z `entity.extraMeta`, `entity.outbound`
   a `entity.description`. Nic se nedopočítává ani nehádá.
3. **Žádné mazání entit.** `@id`, `url` a kanonická adresa zůstávají.
4. **Validní JSON.** Každý blok se parsuje v testu; nevalidní JSON = padající build.
5. **Nulová změna pro Google tam, kde je to správně.** Skupiny si nechají
   `MusicGroup` i `foundingLocation`.
6. **Vratnost.** Celá změna = revert jednoho commitu.

## 4. Bezpečnostní hranice

- Před zásahem se uloží **snapshot JSON-LD** ze 6 stránek (2 sólisté, 1 skupina,
  album, skladba, label) do `reports/seo/jsonld-baseline.json`.
- Po nasazení se stejných 6 stránek stáhne znovu a **diffne** se:
  smí se změnit jen očekávané klíče (`@type`, `member`, `foundingLocation`,
  `description`, případně `sameAs`, `recordLabel`). Když se změní něco jiného,
  je to regrese.
- Testy musí projít **před** commitem: `npm test` + `tsc --noEmit`.
- Kdyby se rozbil build, vrací se commit zpět. Žádné „opravování za pochodu".

## 5. Postup

| Krok | Co | Odhad |
|---|---|---|
| 1 | Snapshot baseline JSON-LD (6 URL) | 10 min |
| 2 | Rozlišení Person / MusicGroup podle `occupation` | 20 min |
| 3 | Zrušení `member`, `foundingLocation` u osob | 10 min |
| 4 | Popis z override (`buildEntityDescription`) | 10 min |
| 5 | Doplnění `sameAs` z `sourceUrls`, `recordLabel` z `RELEASED_BY` | 20 min |
| 6 | Testy: sólista = Person, skupina = MusicGroup, žádný `member`, validní JSON | 20 min |
| 7 | Build, deploy, diff proti baseline | 30 min |

## 6. Výsledek (ověřeno na produkci, 23. 12. 2026)

Diff proti baseline z 6 stránek:

| Stránka | Změna |
|---|---|
| `/raperi/calin` | `MusicGroup` → **`Person`**; `member`, `foundingLocation` pryč; přidáno `birthDate`, `jobTitle`, `homeLocation`, `sameAs`, `recordLabel`; popis z override |
| `/raperi/nik-tendo` | stejně: `Person` |
| `/raperi/psh` | `MusicGroup` **zůstal** (skupina); přidáno `sameAs`; popis z override |
| `/alba/karakoram-dlc` | beze změny |
| `/skladby/calin-pistacie` | beze změny |
| `/labely/milion-plus` | beze změny |

Živý markup Calina:

```json
{ "@type": "Person", "@id": "https://4rap.cz/raperi/calin",
  "birthDate": "1997-08-11", "jobTitle": "rapper",
  "homeLocation": [{"@id": "…/lokality/brno"}, {"@id": "…/lokality/cesko"}],
  "recordLabel": [{"@id": "…/labely/rychli-kluci"}],
  "sameAs": ["…/discogs.com/artist/3578666", "…/instagram.com/calinpan/", …] }
```

`@id` a `url` zůstaly kanonické. Breadcrumb se nezměnil.

### Známý zbytek (neopraveno záměrně)

- **`genre` u osoby.** `Person` vlastnost `genre` nemá; Google neznámé vlastnosti
  ignoruje, takže to není nepravdivý údaj, jen neplatné pole. Oprava = `knowsAbout`
  u osoby, `genre` u kapely. Patří do dalšího deploye, aby se buildy nehromadily.

## 7. Co se nesmí stát

- Že by po opravě zmizel některý blok JSON-LD (Breadcrumb musí zůstat).
- Že by se změnil `@id` nebo `url` — rozbilo by to propojení s Google Knowledge Graph.
- Že by se oprava dotkla textů, které lidé vidí.
- Že by se „opravilo" i to, co bylo správně (PSH).
