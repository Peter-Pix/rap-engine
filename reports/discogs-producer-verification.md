# Discogs — ověření producentských kandidátů (21. 12. 2026)

Metoda: Discogs artist profil (realname, aliasy, variace, skupiny, URL) + kreditní stopa na release, křížené s naší DB (title/aliasy/realname).

| Kandidát | Discogs ID | Identita | Kredity na | Verdikt |
|---|---|---|---|---|
| Annson | [6534756](https://www.discogs.com/artist/6534756) | — | Husky (2018) | ✅ založit |
| Bondyfan | [4820112](https://www.discogs.com/artist/4820112) | alias Frank Wild (4) | GoldCigo, 0002, Cocktail Party, J. Eden Mixtape, Milion+ Paradise | ✅ založit |
| Choppin | [5128198](https://www.discogs.com/artist/5128198) | — | Egotron, Limit, Ofiko, Pozor | ✅ založit |
| Cooari | [4023871](https://www.discogs.com/artist/4023871) | — | Rawbíř (2013) | ✅ založit |
| Dap | [4876475](https://www.discogs.com/artist/4876475) | — | AK-47 (2016) | ✅ založit |
| Day Six | [5535144](https://www.discogs.com/artist/5535144) | varianta Daysix | Reggie Bush, Original, On A Mission, Sbohem Roxano, Husky | ✅ založit |
| Doc Kevy | [5122143](https://www.discogs.com/artist/5122143) | — | Oceán (2016) | ✅ založit |
| Dolin | [3904977](https://www.discogs.com/artist/3904977) | Jan Dolak; IG/FB | Dropbox 0.1, Echo, Oceán, Upboy 6, Green Tea | ✅ založit |
| Downtown | [4023870](https://www.discogs.com/artist/4023870) | — | Rawbíř (2013) | ✅ založit |
| Jakub Lenz | [3566091](https://www.discogs.com/artist/3566091) | alias Robin Mood; Jakub Steve Lenz | Con Lai, Ofiko, Jediná | ✅ založit |
| Jozef Engerer | [733942](https://www.discogs.com/artist/733942) | skupina Moja Reč; Bengerer/Engerer | Na Hrane, Biele Noci, Team Spirit, Dobrí Chlapci 4 | ✅ založit |
| Kill | [6221958](https://www.discogs.com/artist/6221958) | varianta k-ILL | Omertà: The Film, Sbohem Roxano, Husky, Nowa Fala | ✅ založit |
| Miliard | [5128199](https://www.discogs.com/artist/5128199) | — | Ofiko (2016) | ✅ založit |
| Mons Berry | [5091512](https://www.discogs.com/artist/5091512) | — | Ofiko (2016) | ✅ založit |
| Mylk | [5122142](https://www.discogs.com/artist/5122142) | profil: Czech hip hop producer | Excursion, Oceán | ✅ založit |
| Paris Mond | [5122144](https://www.discogs.com/artist/5122144) | — | Oceán (2016) | ✅ založit |
| Peaty F. | [4849615](https://www.discogs.com/artist/4849615) | varianta Peaty / PeatyF | 6Summers, V.S.G., Oceán, Pissoary, Love Hasan | ✅ založit |
| Pilate | [5091016](https://www.discogs.com/artist/5091016) | — | Restart, J. Eden Dva, Dobrá Duše…, Freeride 2, Red Card | ✅ založit |
| Season | [5148011](https://www.discogs.com/artist/5148011) | alias Daniel Dlouhy; Season Beats | Husky, Dardy Luther King, Zhora Vypadá Všechno Líp | ✅ založit |
| Tony Fadd | [3957487](https://www.discogs.com/artist/3957487) | US beatmaker | Rawbíř — tracky 4–5 (Producer) | ✅ založit (kredit je reálný) |
| Vi3e Music | [4803728](https://www.discogs.com/artist/4803728) | Oliver Dvorsky; skupina LNJH | GAME 3OY, Inside, Way To Go, Single Player | ✅ založit |
| Vibe Chief | [4876476](https://www.discogs.com/artist/4876476) | — | AK-47, Husky, Big Boy FM, Ach Ano II | ✅ založit |
| Whizzer Dee | [4849614](https://www.discogs.com/artist/4849614) | Alexander Vashkeba | Oceán, Milion+ Paradise, Love Hasan, Aurora | ✅ založit |
| Reseted Hoe | [5696840](https://www.discogs.com/artist/5696840) | alias Reset Beatz / Resetedh | Morie, Fallin down, Fairytale, Casper EP | ↔ mapovat na artist_resetedh (už existuje) |
| Tony Platt | [252388](https://www.discogs.com/artist/252388) | UK engineer (Platinum Tones) | Equator (1985) — špatné mapování | ❌ nezaložit |

## Souhrn

- **23 producentů doporučeno založit** (všechny s doloženým Discogs artist ID a kreditní stopou).
- **Reseted Hoe** = existující `artist_resetedh` (alias Reset Beatz/Resetedh) — kredit už aplikován na „Sputnik“ (Husky).
- **Tony Platt** zamítnut — byl důsledek špatného `discogsReleaseId` (Equator 1985), ne český rap.
- **Karaoke Tundra** už založen dřív (Strapo EP, 10/10).

## Navazující opravy

- `album_original` / `album_original-deluxe`: opraven release ID (Equator → Original 2020/2021), tracklisty nahrazeny skutečnými (10 + 15), 19 nových kreditů (DJ Wich, Abe, Kyle Junior, Huclberry, Vae Cortez, Special Beatz).
- `album_teraz-uz-naozaj`: odstraněn cizí tracklist (Los Animaloides), stránka dočasně noindex do doplnění; Discogs 4449889 uvádí DMS, Deezer Separ — nesrovnalost zdrojů zdokumentována.
- 26 cizích track entit smazáno se zálohou `.backups/foreign-tracklists-20261221/`; detail v `reports/foreign-tracklist-audit.md`.
