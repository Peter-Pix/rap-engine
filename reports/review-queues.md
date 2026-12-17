# Redakční fronty 4rap.cz

_Generováno `scripts/triage-queues.py` — kandidáti k lidské revizi, ne automatické chyby._

Širší seznam rozporů alb (kde se liší i strukturované zdroje mezi sebou) je v `reports/album-consistency.json` (`npm run audit:albums`).

| Fronta | Počet |
|---|---:|
| Edice (počet skladeb v MDX vs. data) | 16 |
| Sdílená externí ID | 81 |
| Claimy bez doloženého mluvčího | 636 |

## 1 · Edice — rozpor MDX vs. strukturovaná data

| Album | MDX | Strukturováno |
|---|---:|---:|
| [album_bandana](/alba/bandana) | 6 | 3 |
| [album_daleko-bliz](/alba/daleko-bliz) | 4 | 11 |
| [album_jeden](/alba/jeden) | 20 | 2 |
| [album_krtek-money-life](/alba/krtek-money-life) | 7 | 16 |
| [album_la-haine](/alba/la-haine) | 12 | 10 |
| [album_maly-pepek-mixtape-vol-1](/alba/maly-pepek-mixtape-vol-1) | 0 | 14 |
| [album_medusa](/alba/medusa) | 6 | 7 |
| [album_nadohled-i](/alba/nadohled-i) | 12 | 14 |
| [album_navzdy](/alba/navzdy) | 1 | 13 |
| [album_nech-rusa-flexit-ep](/alba/nech-rusa-flexit-ep) | 7 | 1 |
| [album_original](/alba/original) | 11 | 10 |
| [album_posledni](/alba/posledni) | 11 | 5 |
| [album_prozyum-director-s-cut](/alba/prozyum-director-s-cut) | 7 | 17 |
| [album_rodinnej-typ](/alba/rodinnej-typ) | 6 | 1 |
| [album_teraz-uz-naozaj](/alba/teraz-uz-naozaj) | 11 | 6 |
| [album_wagwan](/alba/wagwan) | 6 | 1 |

## 2 · Sdílená externí ID (duplicita vs. reedice)

### isrc `CZA232200445`
- [Masky](/skladby/paulie-garand-masky) `track_paulie-garand-masky`
- [Masky (feat. Sofian Medjmedj)](/skladby/paulie-garand-masky-61917) `track_paulie-garand-masky-61917`

### isrc `CZA232200847`
- [First](/skladby/paulie-garand-first) `track_paulie-garand-first`
- [First (feat. Alan Murin)](/skladby/paulie-garand-first-61847) `track_paulie-garand-first-61847`

### isrc `CZA232200850`
- [Una](/skladby/paulie-garand-una) `track_paulie-garand-una`
- [Una (feat. Alan Murin)](/skladby/paulie-garand-una-61887) `track_paulie-garand-una-61887`

### isrc `CZA232200854`
- [Amonit](/skladby/paulie-garand-amonit) `track_paulie-garand-amonit`
- [Amonit (feat. Koky)](/skladby/paulie-garand-amonit-61937) `track_paulie-garand-amonit-61937`

### isrc `CZA232200856`
- [Nostalgia](/skladby/paulie-garand-nostalgia) `track_paulie-garand-nostalgia`
- [Nostalgia (feat. Kenny Rough)](/skladby/paulie-garand-nostalgia-61957) `track_paulie-garand-nostalgia-61957`

### isrc `CZA232200857`
- [Super 8](/skladby/paulie-garand-super-8) `track_paulie-garand-super-8`
- [Super 8 (feat. Dj Opia)](/skladby/paulie-garand-super-8-61967) `track_paulie-garand-super-8-61967`

### isrc `CZA232400877`
- [Zpět na molo](/skladby/paulie-garand-zpet-na-molo) `track_paulie-garand-zpet-na-molo`
- [Zpět na molo (feat. Kenny Rough)](/skladby/paulie-garand-zpet-na-molo-30001) `track_paulie-garand-zpet-na-molo-30001`

### isrc `CZA232400878`
- [Mise](/skladby/paulie-garand-mise) `track_paulie-garand-mise`
- [Mise (feat. Kenny Rough)](/skladby/paulie-garand-mise-30011) `track_paulie-garand-mise-30011`

### isrc `CZA232400879`
- [Proud](/skladby/paulie-garand-proud) `track_paulie-garand-proud`
- [Proud (feat. Kenny Rough, Rest)](/skladby/paulie-garand-proud-30021) `track_paulie-garand-proud-30021`

### isrc `CZA232400880`
- [Noci & Dny](/skladby/paulie-garand-noci-dny) `track_paulie-garand-noci-dny`
- [Noci & Dny (feat. Kenny Rough, Ben Cristovao)](/skladby/paulie-garand-noci-dny-30031) `track_paulie-garand-noci-dny-30031`

### isrc `CZA232400881`
- [Maják](/skladby/paulie-garand-majak) `track_paulie-garand-majak`
- [Maják (feat. Kenny Rough, Supa)](/skladby/paulie-garand-majak-30041) `track_paulie-garand-majak-30041`

### isrc `CZA232400882`
- [Erupce](/skladby/paulie-garand-erupce) `track_paulie-garand-erupce`
- [Erupce (feat. Kenny Rough)](/skladby/paulie-garand-erupce-30051) `track_paulie-garand-erupce-30051`

### isrc `CZA232400884`
- [Lucky](/skladby/paulie-garand-lucky) `track_paulie-garand-lucky`
- [Lucky (feat. Kenny Rough, Ego)](/skladby/paulie-garand-lucky-30071) `track_paulie-garand-lucky-30071`

### isrc `CZA232400885`
- [No Limit](/skladby/paulie-garand-no-limit) `track_paulie-garand-no-limit`
- [No Limit (feat. Kenny Rough)](/skladby/paulie-garand-no-limit-30081) `track_paulie-garand-no-limit-30081`

### isrc `CZA232400886`
- [Jungle Gin](/skladby/paulie-garand-jungle-gin) `track_paulie-garand-jungle-gin`
- [Jungle Gin (feat. Kenny Rough, Alan Murin)](/skladby/paulie-garand-jungle-gin-30091) `track_paulie-garand-jungle-gin-30091`

### isrc `CZA232400887`
- [512](/skladby/paulie-garand-512) `track_paulie-garand-512`
- [512 (feat. Kenny Rough)](/skladby/paulie-garand-512-30101) `track_paulie-garand-512-30101`

### isrc `CZA232400888`
- [Hlubiny](/skladby/paulie-garand-hlubiny) `track_paulie-garand-hlubiny`
- [Hlubiny (feat. Kenny Rough)](/skladby/paulie-garand-hlubiny-30111) `track_paulie-garand-hlubiny-30111`

### isrc `CZA232400889`
- [Nehledáme nic](/skladby/paulie-garand-nehledame-nic) `track_paulie-garand-nehledame-nic`
- [Nehledáme nic (feat. Kenny Rough, Ben Cristovao)](/skladby/paulie-garand-nehledame-nic-30121) `track_paulie-garand-nehledame-nic-30121`

### isrc `CZA232400890`
- [Bloudim (feat. MC Gey)](/skladby/paulie-garand-bloudim) `track_paulie-garand-bloudim`
- [Bloudim (feat. Kenny Rough, MC Gey)](/skladby/paulie-garand-bloudim-30131) `track_paulie-garand-bloudim-30131`

### isrc `CZA232400891`
- [Pro vás](/skladby/paulie-garand-pro-vas) `track_paulie-garand-pro-vas`
- [Pro vás (feat. Kenny Rough)](/skladby/paulie-garand-pro-vas-30141) `track_paulie-garand-pro-vas-30141`

### isrc `CZUM72200117`
- [nedomestikovatelnej](/skladby/yzomandias-nedomestikovatelnej) `track_yzomandias-nedomestikovatelnej`
- [nedomestikovatelnej](/skladby/yzomandias-nedomestikovatelnej-1) `track_yzomandias-nedomestikovatelnej-1`

### isrc `CZUM72200118`
- [NO PROBLEMO](/skladby/yzomandias-no-problemo) `track_yzomandias-no-problemo`
- [NO PROBLEMO](/skladby/yzomandias-no-problemo-2) `track_yzomandias-no-problemo-2`

### isrc `CZUM72200119`
- [HELIPORT](/skladby/yzomandias-heliport) `track_yzomandias-heliport`
- [HELIPORT](/skladby/yzomandias-heliport-3) `track_yzomandias-heliport-3`

### isrc `CZUM72200121`
- [FVCK FORBES](/skladby/yzomandias-fvck-forbes) `track_yzomandias-fvck-forbes`
- [FVCK FORBES](/skladby/yzomandias-fvck-forbes-5) `track_yzomandias-fvck-forbes-5`

### isrc `CZUM72200122`
- [Voprsklý Kids](/skladby/yzomandias-voprskly-kids) `track_yzomandias-voprskly-kids`
- [Voprsklý Kids](/skladby/yzomandias-voprskly-kids-6) `track_yzomandias-voprskly-kids-6`

### isrc `CZUM72200123`
- [KRYSY](/skladby/yzomandias-krysy) `track_yzomandias-krysy`
- [KRYSY](/skladby/yzomandias-krysy-7) `track_yzomandias-krysy-7`

### isrc `CZUM72200125`
- [GOYARD BAG](/skladby/yzomandias-goyard-bag) `track_yzomandias-goyard-bag`
- [GOYARD BAG](/skladby/yzomandias-goyard-bag-9) `track_yzomandias-goyard-bag-9`

### isrc `CZUM72200126`
- [když jedeme v noci](/skladby/yzomandias-kdyz-jedeme-v-noci) `track_yzomandias-kdyz-jedeme-v-noci`
- [když jedeme v noci](/skladby/yzomandias-kdyz-jedeme-v-noci-10) `track_yzomandias-kdyz-jedeme-v-noci-10`

### isrc `CZUM72200127`
- [TUŠ](/skladby/yzomandias-tus) `track_yzomandias-tus`
- [TUŠ](/skladby/yzomandias-tus-11) `track_yzomandias-tus-11`

### isrc `CZUM72200128`
- [Oči Dokořán Zavřený](/skladby/yzomandias-oci-dokoran-zavreny) `track_yzomandias-oci-dokoran-zavreny`
- [Oči Dokořán Zavřený](/skladby/yzomandias-oci-dokoran-zavreny-12) `track_yzomandias-oci-dokoran-zavreny-12`

### isrc `CZUM72200129`
- [CHCEME TOHO MOC (chceme víc)](/skladby/yzomandias-chceme-toho-moc-chceme-vic) `track_yzomandias-chceme-toho-moc-chceme-vic`
- [CHCEME TOHO MOC (chceme víc)](/skladby/yzomandias-chceme-toho-moc-chceme-vic-13) `track_yzomandias-chceme-toho-moc-chceme-vic-13`

### isrc `CZUM72200130`
- [HND (verze69)](/skladby/yzomandias-hnd-verze69) `track_yzomandias-hnd-verze69`
- [HND (verze69)](/skladby/yzomandias-hnd-verze69-14) `track_yzomandias-hnd-verze69-14`

### isrc `CZUM72200131`
- [jedno bez druhýho neni](/skladby/yzomandias-jedno-bez-druhyho-neni) `track_yzomandias-jedno-bez-druhyho-neni`
- [jedno bez druhýho neni](/skladby/yzomandias-jedno-bez-druhyho-neni-15) `track_yzomandias-jedno-bez-druhyho-neni-15`

### isrc `CZUM72200132`
- [BOOM BOOM POW](/skladby/yzomandias-boom-boom-pow) `track_yzomandias-boom-boom-pow`
- [BOOM BOOM POW](/skladby/yzomandias-boom-boom-pow-16) `track_yzomandias-boom-boom-pow-16`

### isrc `CZUM72200133`
- [TWIX](/skladby/yzomandias-twix) `track_yzomandias-twix`
- [TWIX](/skladby/yzomandias-twix-17) `track_yzomandias-twix-17`

### isrc `CZUM72200134`
- [nikde neni líp než dole](/skladby/yzomandias-nikde-neni-lip-nez-dole) `track_yzomandias-nikde-neni-lip-nez-dole`
- [nikde neni líp než dole](/skladby/yzomandias-nikde-neni-lip-nez-dole-18) `track_yzomandias-nikde-neni-lip-nez-dole-18`

### isrc `CZUM72200135`
- [NEROZUMIM TVÁ ŘEČ (Čadca Rave)](/skladby/yzomandias-nerozumim-tva-rec-cadca-rave) `track_yzomandias-nerozumim-tva-rec-cadca-rave`
- [NEROZUMIM TVÁ ŘEČ (Čadca Rave)](/skladby/yzomandias-nerozumim-tva-rec-cadca-rave-19) `track_yzomandias-nerozumim-tva-rec-cadca-rave-19`

### isrc `CZUM72200136`
- [KOLESO](/skladby/yzomandias-koleso) `track_yzomandias-koleso`
- [KOLESO](/skladby/yzomandias-koleso-20) `track_yzomandias-koleso-20`

### isrc `CZUM72200137`
- [SYPEJ SYPEJ](/skladby/yzomandias-sypej-sypej) `track_yzomandias-sypej-sypej`
- [SYPEJ SYPEJ](/skladby/yzomandias-sypej-sypej-21) `track_yzomandias-sypej-sypej-21`

### isrc `CZUM72200138`
- [tomuver](/skladby/yzomandias-tomuver) `track_yzomandias-tomuver`
- [tomuver](/skladby/yzomandias-tomuver-22) `track_yzomandias-tomuver-22`

### isrc `CZUM72200139`
- [Leela <3](/skladby/yzomandias-leela-3) `track_yzomandias-leela-3`
- [Leela <3](/skladby/yzomandias-leela-3-23) `track_yzomandias-leela-3-23`

### isrc `CZUM72200140`
- [HLAD](/skladby/yzomandias-hlad) `track_yzomandias-hlad`
- [HLAD](/skladby/yzomandias-hlad-24) `track_yzomandias-hlad-24`

### isrc `CZUM72200141`
- [LOYAL B4 ROYAL](/skladby/yzomandias-loyal-b4-royal) `track_yzomandias-loyal-b4-royal`
- [LOYAL B4 ROYAL](/skladby/yzomandias-loyal-b4-royal-25) `track_yzomandias-loyal-b4-royal-25`

### isrc `CZUM72200142`
- [NEROZUMÍ NÁM (2soft)](/skladby/yzomandias-nerozumi-nam-2soft) `track_yzomandias-nerozumi-nam-2soft`
- [NEROZUMÍ NÁM (2soft)](/skladby/yzomandias-nerozumi-nam-2soft-26) `track_yzomandias-nerozumi-nam-2soft-26`

### isrc `CZUM72200143`
- [xanax & tráva](/skladby/yzomandias-xanax-trava) `track_yzomandias-xanax-trava`
- [Xanax & tráva](/skladby/yzomandias-xanax-trava-27) `track_yzomandias-xanax-trava-27`

### isrc `CZUM72200144`
- [až budu mrtvej (Only 4 Stoners)](/skladby/yzomandias-az-budu-mrtvej-only-4-stoners) `track_yzomandias-az-budu-mrtvej-only-4-stoners`
- [až budu mrtvej (Only 4 Stoners)](/skladby/yzomandias-az-budu-mrtvej-only-4-stoners-28) `track_yzomandias-az-budu-mrtvej-only-4-stoners-28`

### isrc `CZUM72200145`
- [KIOSK](/skladby/yzomandias-kiosk) `track_yzomandias-kiosk`
- [KIOSK](/skladby/yzomandias-kiosk-29) `track_yzomandias-kiosk-29`

### isrc `CZUM72200146`
- [WHOLE LOTTA GANG SHIT](/skladby/yzomandias-whole-lotta-gang-shit) `track_yzomandias-whole-lotta-gang-shit`
- [WHOLE LOTTA GANG SHIT](/skladby/yzomandias-whole-lotta-gang-shit-30) `track_yzomandias-whole-lotta-gang-shit-30`

### isrc `CZUM72200147`
- [still trill (rip pimp c)](/skladby/yzomandias-still-trill-rip-pimp-c) `track_yzomandias-still-trill-rip-pimp-c`
- [still trill (rip pimp c)](/skladby/yzomandias-still-trill-rip-pimp-c-31) `track_yzomandias-still-trill-rip-pimp-c-31`

### isrc `CZUM72200148`
- [PALMY (OFF 2018 LUV SONG)](/skladby/yzomandias-palmy-off-2018-luv-song) `track_yzomandias-palmy-off-2018-luv-song`
- [PALMY (OFF 2018 LUV SONG)](/skladby/yzomandias-palmy-off-2018-luv-song-32) `track_yzomandias-palmy-off-2018-luv-song-32`

### isrc `CZUM72200149`
- [dunk/gol](/skladby/yzomandias-dunk-gol) `track_yzomandias-dunk-gol`
- [dunk/gol](/skladby/yzomandias-dunk-gol-33) `track_yzomandias-dunk-gol-33`

### isrc `CZUM72200150`
- [jestli ti na ní/něm fatk záleží tak…](/skladby/yzomandias-jestli-ti-na-ni-nem-fatk-zalezi-tak) `track_yzomandias-jestli-ti-na-ni-nem-fatk-zalezi-tak`
- [jestli ti na ní/něm fatk záleží tak…](/skladby/yzomandias-jestli-ti-na-ni-nem-fatk-zalezi-tak-34) `track_yzomandias-jestli-ti-na-ni-nem-fatk-zalezi-tak-34`

### isrc `CZUM72200151`
- [LSDMDMA](/skladby/yzomandias-lsdmdma) `track_yzomandias-lsdmdma`
- [LSDMDMA](/skladby/yzomandias-lsdmdma-35) `track_yzomandias-lsdmdma-35`

### isrc `CZUM72200153`
- [CALIfornication](/skladby/yzomandias-californication) `track_yzomandias-californication`
- [CALIfornication](/skladby/yzomandias-californication-37) `track_yzomandias-californication-37`

### isrc `CZUM72200154`
- [ztracenej v budoucnosti](/skladby/yzomandias-ztracenej-v-budoucnosti) `track_yzomandias-ztracenej-v-budoucnosti`
- [ztracenej v budoucnosti](/skladby/yzomandias-ztracenej-v-budoucnosti-38) `track_yzomandias-ztracenej-v-budoucnosti-38`

### isrc `CZUM72500847`
- [RATATATA](/skladby/nik-tendo-ratatata) `track_nik-tendo-ratatata`
- [RATATATA (feat. Decky)](/skladby/nik-tendo-ratatata-22361) `track_nik-tendo-ratatata-22361`

### isrc `CZUM72500859`
- [BERSERK](/skladby/nik-tendo-berserk) `track_nik-tendo-berserk`
- [BERSERK (feat. Decky)](/skladby/nik-tendo-berserk-22351) `track_nik-tendo-berserk-22351`

### isrc `DGA052544148`
- [BIG STEPPER](/skladby/ptk-big-stepper) `track_ptk-big-stepper`
- [Big Stepper](/skladby/ptk-big-stepper-8) `track_ptk-big-stepper-8`

### isrc `DGA052573757`
- [SNAD SE TAM NEBUDE STŘÍLET](/skladby/ptk-snad-se-tam-nebude-strilet) `track_ptk-snad-se-tam-nebude-strilet`
- [SNAD SE TAM NEBUDE STŘÍLET](/skladby/ptk-snad-se-tam-nebude-strilet-6) `track_ptk-snad-se-tam-nebude-strilet-6`

### isrc `DGA052582689`
- [KARAKORAM](/skladby/ptk-karakoram) `track_ptk-karakoram`
- [KARAKORAM](/skladby/ptk-karakoram-1) `track_ptk-karakoram-1`

### isrc `DGA052582690`
- [TINTED WINDOWS](/skladby/ptk-tinted-windows) `track_ptk-tinted-windows`
- [TINTED WINDOWS](/skladby/ptk-tinted-windows-2) `track_ptk-tinted-windows-2`

### isrc `DGA052582692`
- [G WAGON](/skladby/ptk-g-wagon) `track_ptk-g-wagon`
- [G WAGON](/skladby/ptk-g-wagon-4) `track_ptk-g-wagon-4`

### isrc `DGA052582693`
- [HLAD](/skladby/ptk-hlad) `track_ptk-hlad`
- [HLAD](/skladby/ptk-hlad-5) `track_ptk-hlad-5`

### isrc `DGA052582694`
- [V8 x 3](/skladby/ptk-v8-x-3) `track_ptk-v8-x-3`
- [V8 x 3](/skladby/ptk-v8-x-3-7) `track_ptk-v8-x-3-7`

### isrc `DGA052582695`
- [VÍŠ JAK BOLÍ ŘÍKAT RIP](/skladby/ptk-vis-jak-boli-rikat-rip) `track_ptk-vis-jak-boli-rikat-rip`
- [VÍŠ JAK BOLÍ ŘÍKAT RIP](/skladby/ptk-vis-jak-boli-rikat-rip-9) `track_ptk-vis-jak-boli-rikat-rip-9`

### isrc `DGA052582696`
- [NEŽ NEJSEM DEAD](/skladby/ptk-nez-nejsem-dead) `track_ptk-nez-nejsem-dead`
- [NEŽ NEJSEM DEAD](/skladby/ptk-nez-nejsem-dead-10) `track_ptk-nez-nejsem-dead-10`

### isrc `DGA052582697`
- [DAY ONES](/skladby/ptk-day-ones) `track_ptk-day-ones`
- [DAY ONES](/skladby/ptk-day-ones-11) `track_ptk-day-ones-11`

### isrc `DGA052582698`
- [NĚKDO PŮJDE Z KOLA VEN](/skladby/ptk-nekdo-pujde-z-kola-ven) `track_ptk-nekdo-pujde-z-kola-ven`
- [NĚKDO PŮJDE Z KOLA VEN](/skladby/ptk-nekdo-pujde-z-kola-ven-12) `track_ptk-nekdo-pujde-z-kola-ven-12`

### isrc `DGA052582699`
- [LOVE BEZ PRÁCE](/skladby/ptk-love-bez-prace) `track_ptk-love-bez-prace`
- [LOVE BEZ PRÁCE](/skladby/ptk-love-bez-prace-13) `track_ptk-love-bez-prace-13`

### isrc `DGA052582700`
- [JÁ VS JÁ](/skladby/ptk-ja-vs-ja) `track_ptk-ja-vs-ja`
- [JÁ VS JÁ](/skladby/ptk-ja-vs-ja-14) `track_ptk-ja-vs-ja-14`

### isrc `DGA052582701`
- [ZRÁDCE](/skladby/ptk-zradce) `track_ptk-zradce`
- [ZRÁDCE](/skladby/ptk-zradce-15) `track_ptk-zradce-15`

### isrc `DGA052582702`
- [?? MÁŠ VÍC ??](/skladby/ptk-mas-vic) `track_ptk-mas-vic`
- [?? MÁŠ VÍC ??](/skladby/ptk-mas-vic-17) `track_ptk-mas-vic-17`

### isrc `DGA052582703`
- [ONLY WAY OUT IS THROUGH THE SHITS 2](/skladby/ptk-only-way-out-is-through-the-shits-2) `track_ptk-only-way-out-is-through-the-shits-2`
- [ONLY WAY OUT IS THROUGH THE SHITS 2](/skladby/ptk-only-way-out-is-through-the-shits-2-18) `track_ptk-only-way-out-is-through-the-shits-2-18`

### isrc `DGA052582704`
- [HLEDÁME V SOBĚ TEN KLID](/skladby/ptk-hledame-v-sobe-ten-klid) `track_ptk-hledame-v-sobe-ten-klid`
- [HLEDÁME V SOBĚ TEN KLID](/skladby/ptk-hledame-v-sobe-ten-klid-19) `track_ptk-hledame-v-sobe-ten-klid-19`

### isrc `DGA0R2457304`
- [Zapaldo Fire (feat. Yzomandias)](/skladby/ptk-zapaldo-fire) `track_ptk-zapaldo-fire`
- [Zapaldo Fire](/skladby/yzomandias-zapaldo-fire) `track_yzomandias-zapaldo-fire`

### isrc `DGA0R2457305`
- [Peaky Blinders (feat. Yzomandias)](/skladby/ptk-peaky-blinders) `track_ptk-peaky-blinders`
- [Peaky Blinders](/skladby/yzomandias-peaky-blinders) `track_yzomandias-peaky-blinders`

### isrc `DGA0R2457307`
- [KSN (feat. Yzomandias)](/skladby/ptk-ksn) `track_ptk-ksn`
- [KSN](/skladby/yzomandias-ksn) `track_yzomandias-ksn`

### isrc `DGA0R2457309`
- [Oko za Oko (feat. Yzomandias, Stein27)](/skladby/ptk-oko-za-oko) `track_ptk-oko-za-oko`
- [Oko za Oko](/skladby/yzomandias-oko-za-oko) `track_yzomandias-oko-za-oko`

### isrc `DGA0R2457311`
- [IceWear (feat. Yzomandias)](/skladby/ptk-icewear) `track_ptk-icewear`
- [IceWear](/skladby/yzomandias-icewear) `track_yzomandias-icewear`

### isrc `FRX452547357`
- [BBL](/skladby/ptk-bbl) `track_ptk-bbl`
- [BBL](/skladby/ptk-bbl-16) `track_ptk-bbl-16`

### upc `8590166926624`
- [Teritorium I](/alba/teritorium-i) `album_teritorium-i`
- [Teritorium II](/alba/teritorium-ii) `album_teritorium-ii`
- [Teritorium III.](/alba/teritorium-iii) `album_teritorium-iii`

## 3 · Claimy bez doloženého mluvčího (revize poslechem)

- [ADiss a Sorty mají společné EP, které vyšlo zhruba půl roku před nahráváním séri](/tvrzeni/adiss-careerfact-sorty-0) `claim_adiss-careerfact-sorty-0`
- [ADiss udělal beat a refrén pro skladbu, na které členové Haha Crew (Irit, Paris,](/tvrzeni/adiss-collaborator-haha-crew-1) `claim_adiss-collaborator-haha-crew-1`
- [V 15 rokoch začal sám produkovať hudbu v programe Fruity Loops.](/tvrzeni/adiss-self-activesince-v-15-tich-som-si-zacal-robit-h) `claim_adiss-self-activesince-v-15-tich-som-si-zacal-robit-h`
- [Album Veľa lásky má 2 hodiny 45 minút a obsahuje 50 skladieb.](/tvrzeni/adiss-self-careerfact-2-hodiny-45-minut-za-rok-sprav) `claim_adiss-self-careerfact-2-hodiny-45-minut-za-rok-sprav`
- [Už 5 rokov sa živí výlučne hudbou.](/tvrzeni/adiss-self-careerfact-hudba-ma-zivi-uz-5-rokov-som-n) `claim_adiss-self-careerfact-hudba-ma-zivi-uz-5-rokov-som-n`
- [ADiss má 30 rokov.](/tvrzeni/adiss-self-careerfact-ja-mam-30-rokov) `claim_adiss-self-careerfact-ja-mam-30-rokov`
- [Vydal album Afrodiziakum približne pol roka pred novembrom 2020.](/tvrzeni/adiss-self-careerfact-pol-roka-predtym-mi-vysiel-cel) `claim_adiss-self-careerfact-pol-roka-predtym-mi-vysiel-cel`
- [Pomáha Dominike Mirgovej s hudbou a strihá jej klipy.](/tvrzeni/adiss-self-careerfact-pre-dominiku-lebo-tak-jej-poma) `claim_adiss-self-careerfact-pre-dominiku-lebo-tak-jej-poma`
- [Nahral pesničku so svojou mamou ako darček na svadbu sestry.](/tvrzeni/adiss-self-careerfact-s-mamou-realne-pesnicku-a-je-t) `claim_adiss-self-careerfact-s-mamou-realne-pesnicku-a-je-t`
- [Pred hudbou pracoval 6–7 rokov ako krupiér v kasíne.](/tvrzeni/adiss-self-careerfact-taku-som-robil-uz-6-7-rokov-ha) `claim_adiss-self-careerfact-taku-som-robil-uz-6-7-rokov-ha`
- [Funguje pod zoskupením Overground Art.](/tvrzeni/adiss-self-careerfact-ty-fungujes-pod-overground-art) `claim_adiss-self-careerfact-ty-fungujes-pod-overground-art`
- [Prvý track nahral v 12 rokoch v detskej izbe na slúchadlový mikrofón.](/tvrzeni/adiss-self-careerfact-ty-si-nahral-prvy-track-ked-si) `claim_adiss-self-careerfact-ty-si-nahral-prvy-track-ked-si`
- [Prvé 4 pesničky vydal v novembri 2020, nahral ich za jeden týždeň.](/tvrzeni/adiss-self-careerfact-v-novembri-minuleho-roku-2020) `claim_adiss-self-careerfact-v-novembri-minuleho-roku-2020`
- [Je jí 21 let.](/tvrzeni/annet-x-self-careerfact-ja-vam-prozradim-ze-tedka-je-m) `claim_annet-x-self-careerfact-ja-vam-prozradim-ze-tedka-je-m`
- [Její album vyšlo 27. listopadu na digitálních platformách.](/tvrzeni/annet-x-self-careerfact-je-venku-od-patku-to-znamena-o) `claim_annet-x-self-careerfact-je-venku-od-patku-to-znamena-o`
- [Její hlavní předností je ohýbání češtiny tak, že frázování zní jako R&B a nepůso](/tvrzeni/annet-x-self-careerfact-to-je-ta-jeji-hlavni-deviza-ze) `claim_annet-x-self-careerfact-to-je-ta-jeji-hlavni-deviza-ze`
- [S producentem Radimem nejprve vytvořili jednotlivé písně, z nichž místo plánovan](/tvrzeni/annet-x-self-producer-z-toho-vznikla-pisnicka-z-toho) `claim_annet-x-self-producer-z-toho-vznikla-pisnicka-z-toho`
- [AstralKid22 říká, že Konex dělá beaty v Pardubicích a on s ním hodně spolupracuj](/tvrzeni/astralkid22-collaborator-konex-0) `claim_astralkid22-collaborator-konex-0`
- [Začal rapovat kolem 13–14 let, když se náhodou dostal k mikrofonu.](/tvrzeni/astralkid22-self-activesince-v-14-alebo-v-13-jsem-se-dostal) `claim_astralkid22-self-activesince-v-14-alebo-v-13-jsem-se-dostal`
- [Jeho aktuální projekt se jmenuje Love22.](/tvrzeni/astralkid22-self-careerfact-love-22) `claim_astralkid22-self-careerfact-love-22`
…a dalších 616
