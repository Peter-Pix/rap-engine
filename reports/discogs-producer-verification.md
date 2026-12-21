# Discogs — ověření producentských kandidátů (21. 12. 2026)

Metoda: Discogs artist profil (realname, aliasy, variace, skupiny, URL) + kreditní stopa na release, křížené s naší DB (title/aliasy/realname).

| Kandidát | Discogs ID | Identita | Kredity na | Verdikt |
|---|---|---|---|---|
| Annson | [6534756](https://www.discogs.com/artist/6534756) | — | Husky (2018) | ✅ založeno |
| Bondyfan | [4820112](https://www.discogs.com/artist/4820112) | alias Frank Wild (4) | GoldCigo, 0002, Cocktail Party, J. Eden Mixtape, Milion+ Paradise | ✅ založeno |
| Choppin | [5128198](https://www.discogs.com/artist/5128198) | — | Egotron, Limit, Ofiko, Pozor | ✅ založeno |
| Cooari | [4023871](https://www.discogs.com/artist/4023871) | — | Rawbíř (2013) | ✅ založeno |
| Dap | [4876475](https://www.discogs.com/artist/4876475) | — | AK-47 (2016) | ✅ založeno |
| Day Six | [5535144](https://www.discogs.com/artist/5535144) | varianta Daysix | Reggie Bush, Original, On A Mission, Sbohem Roxano, Husky | ✅ založeno |
| Doc Kevy | [5122143](https://www.discogs.com/artist/5122143) | — | Oceán (2016) | ✅ založeno |
| Dolin | [3904977](https://www.discogs.com/artist/3904977) | Jan Dolak; IG/FB | Dropbox 0.1, Echo, Oceán, Upboy 6, Green Tea | ✅ založeno |
| Downtown | [4023870](https://www.discogs.com/artist/4023870) | — | Rawbíř (2013) | ✅ založeno |
| Jakub Lenz | [3566091](https://www.discogs.com/artist/3566091) | alias Robin Mood; Jakub Steve Lenz | Con Lai, Ofiko, Jediná | ✅ založeno |
| Jozef Engerer | [733942](https://www.discogs.com/artist/733942) | skupina Moja Reč; Bengerer/Engerer | Na Hrane, Biele Noci, Team Spirit, Dobrí Chlapci 4 | ✅ založeno |
| Kill | [6221958](https://www.discogs.com/artist/6221958) | varianta k-ILL | Omertà: The Film, Sbohem Roxano, Husky, Nowa Fala | ✅ založeno |
| Miliard | [5128199](https://www.discogs.com/artist/5128199) | — | Ofiko (2016) | ✅ založeno |
| Mons Berry | [5091512](https://www.discogs.com/artist/5091512) | — | Ofiko (2016) | ✅ založeno |
| Mylk | [5122142](https://www.discogs.com/artist/5122142) | profil: Czech hip hop producer | Excursion, Oceán | ✅ založeno |
| Paris Mond | [5122144](https://www.discogs.com/artist/5122144) | — | Oceán (2016) | ✅ založeno |
| Peaty F. | [4849615](https://www.discogs.com/artist/4849615) | varianta Peaty / PeatyF | 6Summers, V.S.G., Oceán, Pissoary, Love Hasan | ✅ založeno |
| Pilate | [5091016](https://www.discogs.com/artist/5091016) | — | Restart, J. Eden Dva, Dobrá Duše…, Freeride 2, Red Card | ✅ založeno |
| Season | [5148011](https://www.discogs.com/artist/5148011) | alias Daniel Dlouhy; Season Beats | Husky, Dardy Luther King, Zhora Vypadá Všechno Líp | ✅ založeno |
| Tony Fadd | [3957487](https://www.discogs.com/artist/3957487) | US beatmaker | Rawbíř — tracky 4–5 (Producer) | ✅ založeno |
| Vi3e Music | [4803728](https://www.discogs.com/artist/4803728) | Oliver Dvorsky; skupina LNJH | GAME 3OY, Inside, Way To Go, Single Player | ✅ založeno |
| Vibe Chief | [4876476](https://www.discogs.com/artist/4876476) | — | AK-47, Husky, Big Boy FM, Ach Ano II | ✅ založeno |
| Whizzer Dee | [4849614](https://www.discogs.com/artist/4849614) | Alexander Vashkeba | Oceán, Milion+ Paradise, Love Hasan, Aurora | ✅ založeno |
| Reseted Hoe | [5696840](https://www.discogs.com/artist/5696840) | alias Reset Beatz / Resetedh | Morie, Fallin down, Fairytale, Casper EP | ↔ mapovat na artist_resetedh (už existuje) |
| Tony Platt | [252388](https://www.discogs.com/artist/252388) | UK engineer (Platinum Tones) | Equator (1985) — špatné mapování | ❌ nezaložit |

## Souhrn

> **Stav 21. 12.:** 27 producentů založeno (23 z tohoto seznamu + 4 z opravených kreditů Ektora — JL/Juraj Lichvár, Miku, Sean Brown, Til December). Deryck čeká na doplnění DMS tracklistu.

- **23 producentů doporučeno založit** (všechny s doloženým Discogs artist ID a kreditní stopou).
- **Reseted Hoe** = existující `artist_resetedh` (alias Reset Beatz/Resetedh) — kredit už aplikován na „Sputnik“ (Husky).
- **Tony Platt** zamítnut — byl důsledek špatného `discogsReleaseId` (Equator 1985), ne český rap.
- **Karaoke Tundra** už založen dřív (Strapo EP, 10/10).

## Navazující opravy

- `album_original` / `album_original-deluxe`: opraven release ID (Equator → Original 2020/2021), tracklisty nahrazeny skutečnými (10 + 15), 19 nových kreditů (DJ Wich, Abe, Kyle Junior, Huclberry, Vae Cortez, Special Beatz).
- `album_teraz-uz-naozaj`: odstraněn cizí tracklist (Los Animaloides), stránka dočasně noindex do doplnění; Discogs 4449889 uvádí DMS, Deezer Separ — nesrovnalost zdrojů zdokumentována.
- 26 cizích track entit smazáno se zálohou `.backups/foreign-tracklists-20261221/`; detail v `reports/foreign-tracklist-audit.md`.
