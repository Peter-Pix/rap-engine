# 4RAP • Provozní uzávěra katalogu

Referenční commit 8fabffe4a575576021b39ee39740908b2a61d987. Kontrola chrání nezměněnost. Ani existující soubor, ani jeho otisk nepotvrzují pravdivost. **44rap a RapMonitor jsou vyloučené sběrné aplikace.** Nevolat je při kontrole, nepoužívat jejich exporty jako podklady, necitovat, neověřovat jednu druhou. Ani odkaz na ně, importovaný identifikátor či starý údaj v cache není důkaz. Bez nezávislého dokladu nesmí vzniknout nový schválený fakt. Historické položky zůstávají beze změny. Vyžadují soukromé posouzení původu po jednotlivých polích.

## Rozsah a ověření

- [Referenční běh](https://github.com/Peter-Pix/rap-engine/actions/runs/51050578790) nejprve porovnal Git stromy content a public/images s main. SHA-256 v scripts/freeze/manifest.json zahrnuje cesty i bajty 47 708 zdrojových souborů v content/entities a content/events.json, dále 557 obrázků. Při změně konců řádků se build zastaví. Použít čistý checkout bez konverze LF. Nový kořen v content je zakázán. Historický content/.original-backup není ve Vercel balíčku, je navíc chráněn Git stromem v CI.
- Skript kontroluje i mapu src/lib/content/images.ts. Odvozené otisky po buildu zahrnují ID a hodnoty 15 336 entit podle typu, mapování 15 336 tras na ID, 66 344 hran včetně typu a směru, zpětné vazby a 15 317 položek hledání. Počet složek se nemusí rovnat počtu veřejných položek. Zachovat pravidla vyřazení. Rozložení grafu a proměnlivé skóre indexace nejsou zdrojové skutečnosti.
- npm run freeze:check ověří pracovní strom před sestavením. npm run freeze:test spustí v dočasné kopii skutečné npm run build s kontrolními náhradami npx a next. U vadných dat se nesmí spustit ani první nástroj. U čisté kopie se musí spustit. Další pozitivní kontrola CI skutečně sestaví cache a spustí stávající testy. node scripts/freeze/check.mjs built zkontroluje i odvozená data.
- [První negativní testy](https://github.com/Peter-Pix/rap-engine/actions/runs/51050932167) zahrnují odebrání celé entity, odebrání jediného souboru, jeden znak v názvu a jeden cíl vazby při stejném počtu položek, nový kořen, ztracený a změněný manifest. Staré přepínače SKIP_VALIDATION a CONTENT_REGRESSION_OK nesmějí test obejít.
- Produkční cesta vercel.json → npm run build → npm run cache:build → kontrola zdrojů → generování cache → kontrola zdrojů a výstupu → next build → opakovaná kontrola. Žádné automatické přegenerování reference. Spouštění samotného next build, použití starého předpřipraveného výstupu a ruční povýšení jiného deploymentu nejsou chráněné touto cestou.

## Mapa zápisů a odpovědnost

| Povrch | Cíl a režim na větvi | Kontrola vlastníka před aktivací |
|---|---|---|
| GitHub Actions ingest-events.yml | Pondělí 07 UTC, Songkick → content/events.json → PR. Job vypnut pro plán i ruční spuštění, CLI zastaven. | Správce repa zkontroluje běžící úlohy a již otevřené importní PR. |
| check-releases.yml a check-interviews.yml | Po/Pá 06 UTC a Ne 06 UTC. Zakládání issues a štítků, nikoli přímý zápis do katalogu. Job i CLI pozastaveny. | Ověřit i jiné účty, které z issues tvoří změny. |
| content-integrity.yml | Aktivní kontrola při push main, pracovní větve a PR. Oprávnění jen ke čtení. Reporty preflight a triage nejsou zdroje. | Nastavit povinnou úspěšnost integrity před sloučením. |
| scripts/hourly-sync.ts a add-new-artists-from-base44.ts | Externí příjem, generování souborů, obrázky, Git commit. Vstup zastaven. | Zastavit také cron, LaunchAgent nebo dávku v kopiích starších než tato větev. |
| Skripty sběru, importů, propojování a oprav | Viz přiložený seznam a inventář po souborech. Vybrané vstupy pozastaveny přímo. Historické nástroje mohou změnit místní checkout, proto je nespouštět. | Přidělit botům jen read-only checkout a vlastní dočasný adresář pro reporty. Vzniklý rozdíl zablokuje sestavení. |
| Přímý editor, GitHub web/API, agent, pull request, merge, ruční kopie | scripts/install-hooks.sh kontroluje staged strom před starým přepínačem. Hook sám nezachytí webové úpravy ani všechny lokální zápisy. | Instalovat přes npm prepare v čisté kopii. Vyžadovat CI i pro správce a zakázat přímé push do main. |
| API v1 a knihovny | Autorizované proxy 44rap a rap-monitor včetně GET, /tracks a změny /artists odpovídají 410. Lokální čtení interpretů zůstává. Knihovny služeb vracejí chybu bez síťového volání. | Odstranit přístup agentů k samostatným konektorům a starým úlohám mimo repo. Tyto aplikace se při budoucím odemčení katalogu neobnovují jako zdroj. |
| Sentinel • /api/sentinel/decide | Autentizovaný zápis decision a statusu fact_version pozastaven odpovědí 423. Login a čtení zůstává. | Správce DB zvlášť ověří skutečná oprávnění a jiné klienty. |
| Sentinel • CLI a SQL | cli.py seed/approve/revoke a visibility-gate.py blokovány. Poslední skript při testu vkládá a maže řádky. CLI status a export čtou v read-only transakci. Export je lokální soukromý soubor. | Žádné spuštění schema.sql ani publikační import exportu. Smazání či urgentní stažení řešit samostatným schváleným postupem. |
| /api/errors | Provozní INSERT a rotace DELETE v sentinel.client_error, mimo katalog. | Nechat pouze nezbytná práva k telemetrii. |
| Přihlášky, feedback, dotazy | Přihlášky a hlášení posílají e-mail, dotazy čtou data. | Z přijatých zpráv nic automaticky nezapisovat, neveřejné reporty necommitovat. |

## Provozní aktivace a návrat

1. Výchozí větev main zůstává do schválení beze změny. K 22. 12. 2026 měl GitHub čtyři aktivní workflow. Poslední pozorované plánované běhy ingest-events a check-releases z 21. 12. byly neúspěšné. Chyba běhu není potvrzení vypnutí. Na main se do sloučení uplatňují původní plány.
2. Správce sepíše mimo Git všechny běžící cron, LaunchAgents, agenty, webhooks a externí databázové klienty. U každého vlastník, cíl, poslední doběh, zastavení plánovače, stav rozpracovaných jobů, zbývající fronta a způsob obnovy. Staré klony ani běžící procesy nová větev nezastaví.
3. Pro PostgreSQL spustit soukromě scripts/freeze/audit-sentinel.sql v režimu čtení za každou skutečnou aplikační roli. Ověřit zejména role z připojení, v dokumentaci je sentinel_app a ve schématu archiv_app. Prověřit zděděná oprávnění, funkce, spouštěče, servisní účty i případné DB plánovače. Pro katalogové tabulky sentinel.source_registry, source_snapshot, observation, identity, fact_version, fact_evidence, decision, review_case a run vyžadovat pouze SELECT. Samostatně vyřešit telemetrii. Neprovádět neověřené plošné revokace. Repo neobsahuje aktuální stav neveřejné databáze.
4. V pravidlech GitHub vyžadovat schválení změn referenčního manifestu, kontrolního kódu, workflow, hooků, package.json, vercel.json a samotných pravidel vlastníkem. Kontrolu v repu může člověk s právy měnit spolu s pravidly. Nezávislou referenci uložit v chráněném nastavení mimo měnitelnou větev. Ve Vercelu zachovat npm run build a publikovat pouze z prověřeného commitu. Ani úspěšný GitHub job automaticky neřídí nezávislé nasazení.
5. Ověřit čistý preview build, zákaz zápisu, normální čtení a rozdíl proti referenčnímu SHA. Po schválení aktivovat jen po kontrole běžících úloh. Při regresi ponechat přístupy omezené a vrátit poslední bezpečný build. Neschvalovat nové otisky jako způsob nápravy. Bez explicitního rozhodnutí vlastníka importy neobnovovat.

## Inventář po souborech

python3 scripts/freeze/inventory.py vypíše souborové cesty a příznaky. Statické nálezy znamenají místa ke kontrole, ne potvrzené zápisy. Výskyt názvu sběrné aplikace v historických souborech pouze počítá kandidáty. Žádné hodnoty ani seznam osob se nezveřejňují. Absence zmínky nedokládá původ.

[Kontrolní běh](https://github.com/Peter-Pix/rap-engine/actions/runs/51051348907) našel na zmrazeném vstupu 116 složek se zmínkou o sběrných aplikacích nebo Base44. Nejde o počet nepravdivých faktů. Starší fix-feat-sources-titles.py mohl doplnit příznak verified na základě sběrné aplikace. Byl proto samostatně zastaven. Při soukromé revizi prověřit i profile.json, tracks.json včetně rap_monitor, tags_genre a kreditů, AI souhrny, staré feat vazby, obrázky a následné použití v JSON-LD. Otisk chrání i historicky nejisté hodnoty před další změnou. Historické publikování tento krok nereviduje.

Pracovní inventář v [souboru TSV](catalog-writers.tsv) pokrývá skripty a statické nálezy. Příznaky files, database, remote, delegate a collection odpovídají výskytu práce se soubory, SQL, HTTP metod, spouštění dalších úloh a značek kolektorů. Například textový výskyt DELETE může být jen poznámka. manual-review neručí za bezpečnost. Stav hold znamená zákaz provozního spouštění, nikoliv změnu kódu každého historického skriptu. Knihovny a testy nezískávají oprávnění k zápisu. Diagnostické nástroje ve scripts/freeze jsou oddělené od inventarizovaných původních zdrojů. Aplikační cache a limity AI v paměti nemění trvalý katalog.

Kontrolní příkazy z kořene repozitáře po instalaci stejných závislostí jako v CI:

```sh
npm run freeze:check
npm run freeze:test
node --import=tsx --test scripts/freeze/services.test.mjs
python3 scripts/freeze/inventory.py
npm run cache:build
npm test
npm run build
```
