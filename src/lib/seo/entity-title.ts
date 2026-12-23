// Cílené SEO override pro stránky, které v GSC rankují vysoko, ale mají nízké
// CTR. Ostatní entity vracejí původní title/description — funkční stránky
// neměníme (drží se jako kontrolní skupina).
//
// Pravidla pro texty:
//  1. **Konkrétno napřed.** Věta typu „je známý melodickým rapem" je zakázaná —
//     v SERPu nezabírá místo a nikdo na ni nekliká.
//  2. **Jen existující fakta.** Všechno níž je z `extraMeta` (datum narození,
//     původ, label, activeSince), z alba/skladby v katalogu nebo z `note`.
//     Žádné nové tvrzení, žádné sliby (koncerty, ceny, prodeje), které v datech
//     nejsou.
//  3. **Věk ne, rok ano.** „29 let" zestárne, „nar. 1997" ne.
//  4. Title ≤ 60 znaků (bez brandu, ten doplňuje layout), description ≤ 160.

export interface TitleEntity {
  id?: string;
  type: string;
  title: string;
}

interface ArtistSeo {
  title: string;
  description: string;
}

/**
 * Top 20 profilů podle zobrazení v GSC (export 16. 6. – 15. 12. 2026).
 *
 * Pozor: `forest-blunt` (CTR 5,2 %), `dj-enemy` (4,7 %), `hellwana` (6,7 %),
 * `resetedh` (7,5 %) a `dokkeytino` (7,7 %) ze seznamu záměrně chybí — u nich
 * metadata fungují a jsou kontrolní skupinou. Nemá smysl je přepisovat.
 */
const ARTIST_SEO: Record<string, ArtistSeo> = {
  artist_calin: {
    // 23 834 zobrazení, CTR 0,193 %, pozice 8,44
    title: "Calin – rapper z Brna, alba, písničky a spolupráce",
    description:
      "Calin (Călin Panfili), nar. 1997 v Kišiněvě, rapper z Brna. Alba, písničky a spolupráce — od Svědomí po Roadtrip s Viktorem Sheenem.",
  },
  "artist_nik-tendo": {
    // 5 690 zobrazení, CTR 0,158 %, pozice 8,29
    title: "Nik Tendo – rapper z Pardubic, alba 7 a Fatamorgana",
    description:
      "Nik Tendo (Dominik Citta), nar. 1993 v Pardubicích, label Milion+. Alba 7, Fatamorgana a Restart & Lunazar, duo Double Trouble s Yzomandiasem.",
  },
  artist_kali: {
    // 5 565 zobrazení, CTR 0,395 %, pozice 10,05
    title: "Kali – rapper z Petržalky, hity a alba",
    description:
      "Kali (Koloman Magyary), nar. 1982 v Bratislavě, na scéně od 2008. Hity Užívám si to a Je mi ľúto, porotce The Voice Česko Slovensko.",
  },
  artist_ptk: {
    // 1 909 zobrazení, CTR 0,419 %, pozice 6,54
    title: "PTK – rapper z Chebu, alba a žebříčky IFPI",
    description:
      "PTK (Patrik Aišman), nar. 1994 v Chebu, label Iced Out Gang. Alba GOLDEN HILL a SILENT KILL, peak #1 v českém žebříčku IFPI.",
  },
  artist_yzomandias: {
    // 1 512 zobrazení, CTR 0,066 %, pozice 9,87
    title: "Yzomandias – rapper z Karlových Varů, zakladatel Milion+",
    description:
      "Yzomandias (Jakub Vlček), nar. 1991, dříve Logic. Zakladatel Milion+ Entertainment a jeden z průkopníků českého trapu. Alba a spolupráce.",
  },
  "artist_fobia-kid": {
    // 1 445 zobrazení, CTR 1,592 %, pozice 9,36
    title: "Fobia Kid – rapper z Oravy, underground a EVANGELION",
    description:
      "Fobia Kid (Mateus Mampouya) je slovenský rapper z Námestova na Oravě. Bývalý člen Comebackgangu, album EVANGELION (2026). Alba a spolupráce.",
  },
  artist_saul: {
    // 1 402 zobrazení, CTR 1,213 %, pozice 8,20
    title: "Saul – rapper a producent, WeLoveVerySimple",
    description:
      "Saul je slovenský zpěvák, rapper a producent, člen WeLoveVerySimple a bývalý člen KHANS. Alba Niekde v oblakoch, Chaos a S.A.M.O.",
  },
  "artist_james-cole": {
    // 1 095 zobrazení, CTR 0,274 %, pozice 13,09
    title: "James Cole – rapper a producent, 2× Anděl",
    description:
      "James Cole (Daniel Ďurech) je český rapper a producent z Brandýsa nad Labem. Supercrooo s Hugem Toxxxem, 2× Anděl, album Done (2025).",
  },
  artist_maniak: {
    // 1 085 zobrazení, CTR 0,369 %, pozice 10,51
    title: "Maniak – brněnský rapper, Ach Ano a Husky",
    description:
      "Maniak (Jiří Veselý), nar. 1992 v Brně, ruské kořeny. Label Ach Ano, série Ach Ano, album Husky a Černej kůň s DJ Wichem.",
  },
  artist_refew: {
    // 889 zobrazení, CTR 0,562 %, pozice 8,19
    title: "Refew – rapper z Palmovky, příběhy z Libně",
    description:
      "Refew (Erik Gábor), nar. 1993, rapper z pražské Libně a Palmovky. Label Blakkwood Records. Přezdívka Refew znamená „uprchlík“.",
  },
  artist_psh: {
    // 852 zobrazení, CTR 0,117 %, pozice 8,72
    title: "PSH – Peneři strýčka Homeboye, základ českého rapu",
    description:
      "PSH neboli Peneři strýčka Homeboye: Orion, Vladimir 518 a DJ Richard, později Mike Trafik. Debut Repertoár (2001), základ českého hip hopu.",
  },
  artist_ektor: {
    // 807 zobrazení, CTR 0,248 %, pozice 13,68
    title: "Ektor – rapper, Detektor Records a 26× platina",
    description:
      "Ektor (Marko Elefteriadis), nar. 1985, zakladatel Detektor Records. První český sólový rapper na O2 areně, 26 platinových desek IFPI.",
  },
  artist_ego: {
    // 570 zobrazení, CTR 0,175 %, pozice 7,58
    title: "Ego – rapper z Piešťan, Kontrafakt",
    description:
      "Ego (Michal Straka), nar. 1983, slovenský rapper a textař, člen Kontrafaktu. Label Tvoj Tatko Records, na scéně od 1996.",
  },
  artist_astralkid22: {
    // 243 zobrazení, CTR 2,469 %, pozice 5,91
    title: "astralkid22 – rapper a producent, Conspiracy Flat",
    description:
      "astralkid22 (Jakub Miškovič) je slovenský rapper, producent a DJ z Bratislavy. Klíčový člen uskupení Conspiracy Flat, na scéně od 2018.",
  },
  artist_vneumicky: {
    // 207 zobrazení, CTR 3,865 %, pozice 7,92
    title: "vneumicky – rapové duo z Plzně, Skvrňany a Bory",
    description:
      "vneumicky je plzeňské rapové duo ze Skvrňan a Bor. Underground rap s nadhledem, humorem a syrovými texty, aktivní od roku 2016.",
  },

  // ── Druhá vlna: labely, žánry, lokality, skladby ──────────────────────

  "label_milion-plus": {
    // 614 zobrazení, CTR 0,326 %, pozice 7,92
    title: "Milion+ – label, rappeři a katalog",
    description:
      "Milion+ Entertainment je české hip-hopové vydavatelství založené v roce 2015 v Pardubicích, vzniklé z YZO Empire. Roster, alba a katalog labelu.",
  },
  "label_rychli-kluci": {
    // 720 zobrazení, CTR 1,111 %, pozice 7,60
    title: "Rychlí kluci – label, rappeři a alba",
    description:
      "Rychlí kluci je český rap a R&B label z pražské scény, propojený s Mike Roft Records. Rappeři, alba a katalog labelu na 4rap.cz.",
  },
  genre_trap: {
    // 594 zobrazení, CTR 1,010 %, pozice 7,99
    title: "Trap – co to je, jak zní a kdo ho v Česku dělá",
    description:
      "Trap je subžánr hip-hopu z Atlanty — 808 basy, rychlé hi-haty a temná atmosféra. Kdo ho v Česku a na Slovensku dělá, alba a skladby.",
  },
  genre_horrorcore: {
    // 503 zobrazení, CTR 1,590 %, pozice 6,85
    title: "Horrorcore – temný rap, původ a čeští zástupci",
    description:
      "Horrorcore je subžánr hip-hopu s tematikou hororu, násilí a okultismu, vznikl v 80. letech v USA. Čeští zástupci a alba na 4rap.cz.",
  },
  location_brno: {
    // 1 009 zobrazení, CTR 1,586 %, pozice 6,67
    title: "Brno – rapová scéna, rappeři a labely",
    description:
      "Moravská rapová scéna postavená na skills, ne na lokaci. Vrstvy: OG freestyle (Tafrob, DJ Opia), street crew (1312 Records, Michajlov), trap (Maniak, Stein27).",
  },
  location_praha: {
    // 634 zobrazení, CTR 1,420 %, pozice 8,06
    title: "Praha – rapová scéna, rappeři a labely",
    description:
      "Hlavní město a centrum českého rapu. Vrstvy: writer DNA (PSH, LA4), estetický experiment (Supercrooo, Hugo Toxxx), street (Ektor, Marpo), grime (Smack).",
  },
  "track_calin-pistacie": {
    // 1 215 zobrazení, CTR 0,412 %, pozice 9,09
    title: "Calin – Pistácie (feat. Sofian Medjmedj), album 2024",
    description:
      "Pistácie od Calina s hostem Sofian Medjmedj. Skladba z alba Bieber Fever Tour Life (2024), délka 2:54. Album, tracklist a kredity na 4rap.cz.",
  },
  "track_ektor-upgrade": {
    // 468 zobrazení, CTR 1,282 %, pozice 7,87
    title: "Ektor – Upgrade z alba Detektor III (2023)",
    description:
      "Upgrade je skladba Ektora z alba Detektor III (2023), žánrově trap a new school. Tracklist, kredity a celé album na 4rap.cz.",
  },
};

export function buildEntityTitle(entity: TitleEntity): string {
  const title = String(entity.title ?? "").trim();
  if (!title) return title;
  const seo = entity.id ? ARTIST_SEO[entity.id] : undefined;
  return seo?.title ?? title;
}

export function buildEntityDescription(entity: TitleEntity): string | undefined {
  const seo = entity.id ? ARTIST_SEO[entity.id] : undefined;
  return seo?.description;
}

/** Pro testy a reporty: kolik profilů má cílená metadata. */
export function listSeoOverrides(): string[] {
  return Object.keys(ARTIST_SEO);
}
