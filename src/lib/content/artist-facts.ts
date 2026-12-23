/**
 * Hero fakta pro profil interpreta.
 *
 * Zásada: **nic se nevymýšlí.** Všechno se čte z už existujících polí entity
 * (`extraMeta.birthDate`, `origin`, `city`, `activeSince`, `label`, `realName`,
 * `note`) nebo z názvu navázaného rozhovoru. Žádná AI biografie, žádné nové
 * faktické tvrzení — jen výběr a naformátování toho, co v katalogu je.
 *
 * Proč: holý profil bez konkrétního háku je jen výpis diskografie. „Dělá
 * melodický rap a je oblíbený" nikoho neklikne. „Nar. 1997 v Kišiněvě, na scéně
 * od 2016, Roadtrip se Sheenem = nejprodávanější česká deska roku" ano.
 */

// Anglické názvy zemí v datech vypadají na českém webu jako překlep.
const COUNTRY_CS: Record<string, string> = {
  slovakia: "Slovensko",
  "czech republic": "Česko",
  czechia: "Česko",
  germany: "Německo",
  austria: "Rakousko",
  poland: "Polsko",
  hungary: "Maďarsko",
  ukraine: "Ukrajina",
  moldova: "Moldavsko",
  russia: "Rusko",
  romania: "Rumunsko",
  "united kingdom": "Velká Británie",
  "united states": "USA",
};

/** „Bratislava-Petržalka, Slovakia" → „Bratislava-Petržalka, Slovensko". */
export function localizeCountry(value: string): string {
  return value.replace(/,\s*([A-Za-zČŠŘŽěščřž ]+)$/, (m, country: string) => {
    const cs = COUNTRY_CS[country.trim().toLowerCase()];
    return cs ? `, ${cs}` : m;
  });
}

export interface ArtistFact {
  /** Stabilní klíč pro testy a klienty. */
  key: "vek" | "narozeni" | "puvod" | "scena" | "label" | "jmeno";
  /** Malý uppercase label nad hodnotou. */
  label: string;
  /** Krátká hodnota — musí se vejít na jeden řádek na mobilu. */
  value: string;
}

export interface ArtistHook {
  /** Nosná replika nebo nejkonkrétnější věta z kontextu. */
  text: string;
  /** `quote` = skutečná replika z rozhovoru (uvozovky jsou na místě),
   *  `fact` = věta z kontextu profilu (uvozovky by lhaly). */
  kind: "quote" | "fact";
  /** Odkud to je — „rozhovor: …" nebo „kontext". */
  attribution: string;
  /** Odkaz na zdroj (rozhovor), pokud existuje. */
  href?: string;
}

export interface ArtistFacts {
  facts: ArtistFact[];
  hook: ArtistHook | null;
}

export interface ArtistFactInput {
  extraMeta?: Record<string, unknown> | null;
  /** Název entity (pro případ, že chybí realName). */
  title?: string;
  /** MDX tělo profilu — záložní zdroj háku, když chybí `extraMeta.note`. */
  content?: string | null;
}

export interface LinkedInterview {
  title: string;
  slug: string;
}

const MONTHS_SHORT = [
  "1.", "2.", "3.", "4.", "5.", "6.", "7.", "8.", "9.", "10.", "11.", "12.",
];

/** "1997-08-11" → "11. 8. 1997". Cokoli jiného vrátí null (nic nevymýšlíme). */
export function formatBirthDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const [, y, mo, d] = m;
  const month = parseInt(mo, 10);
  const day = parseInt(d, 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${day}. ${MONTHS_SHORT[month - 1]} ${y}`;
}

/** Věk k danému dni. Neznámé/neplatné datum → null. */
export function ageFromBirthDate(birthDate: unknown, now: Date): number | null {
  if (typeof birthDate !== "string") return null;
  const m = birthDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = parseInt(m[1], 10);
  const month = parseInt(m[2], 10);
  const day = parseInt(m[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  let age = now.getUTCFullYear() - year;
  const beforeBirthday =
    now.getUTCMonth() + 1 < month ||
    (now.getUTCMonth() + 1 === month && now.getUTCDate() < day);
  if (beforeBirthday) age -= 1;
  if (age < 0 || age > 120) return null;
  return age;
}

/** Věk ve stylu „29 let" / „1 rok" / „4 roky" / „28" (numerická zkratka). */
export function formatAge(age: number): string {
  if (age === 1) return "1 rok";
  if (age >= 2 && age <= 4) return `${age} roky`;
  return `${age} let`;
}

/**
 * „Kišiněv (Moldavsko); žije v Brně" → { place: "Kišiněv, Moldavsko", city: "Brno" }.
 * Závorku rozbalí do čitelné podoby, „žije v …" přesune do samostatné hodnoty.
 */
export function parseOrigin(
  origin: unknown,
  city: unknown,
): { place: string | null; city: string | null; lives: string | null } {
  const out: { place: string | null; city: string | null; lives: string | null } = {
    place: null,
    city: null,
    lives: null,
  };
  const cityRaw = typeof city === "string" ? city.trim() : "";
  if (cityRaw) out.city = cityRaw;

  if (typeof origin !== "string" || !origin.trim()) return out;
  const parts = origin.split(/;\s*/).map((p) => p.trim()).filter(Boolean);
  for (const part of parts) {
    const lives = part.match(/^(?:žije|působí|usazen)\s+v\s+(.+)$/i);
    if (lives) {
      // „žije v Brně" je lokál — samotné „Brně" by vypadalo špatně.
      // Preferujeme pole `city`; když chybí, necháme celou frázi jako doplněk.
      if (!out.city) out.lives = part;
      continue;
    }
    if (out.place) continue;
    const withParen = part.match(/^([^(]+)\(([^)]+)\)$/);
    out.place = withParen
      ? `${withParen[1].trim().replace(/,$/, "")}, ${withParen[2].trim()}`
      : part.replace(/,$/, "");
  }
  return out;
}

// ── Hák z kontextu (extraMeta.note) ──────────────────────────────────────
// Vybíráme nejkonkrétnější větu, ne první. Skóre = čísla + „konkrétní" slova.
const HOOK_SIGNALS: Array<[RegExp, number]> = [
  [/\d{4}/, 3], // rok
  [/\d/, 1], // jakékoli číslo
  [/nej(prodávan|úspěš|slavn|poslouchan|lepš)/i, 5],
  [/rekord/i, 4],
  [/ocen|vyhrál|získal|cena|ceny|slavík|anděl/i, 3],
  [/prvn[ího]/i, 3],
  [/alter ego|přezdív|pseudonym/i, 3],
  [/absolvent|univerzit|vystudoval/i, 2],
  [/původ|kořen|přistěhoval/i, 2],
  [/debut|průlom|prorazil/i, 2],
  [/vyprod|naplnil|hal(y|u)|stadion|aren/i, 3],
  [/zakladatel|založil/i, 2],
  [/než se stal|předtím|původně|vyučil|vystudoval|pracoval jako|byl členem|odešel/i, 4],
  [/přesmyčk|přezdív|alter ego|pseudonym/i, 2],
];

/** Chvála bez obsahu — přesně to, co v hero nechceme („obrovská fanouškovská základna"). */
const GENERIC_PRAISE =
  /obrovsk|masivn|fanouškovsk|nejúspěšnějš|nejposlouchanější|patří k nej|jedním z nej|dokázal si vybudovat|je známý tím|oblíben|výraznou měrou/i;

/** Věty, které jsou jen výčet releasů — v hero vypadají jako ctrl+c z Discogs. */
const CREDIT_DUMP = /^(debut|singl|album|ep|mixtape|feat|kolabo|spoluprác|autor|vydal|nahrál|podílel)/i;

/** Poznámky o kvalitě dat („není veřejné", „neověřeno") do hero nepatří. */
const META_COMMENTARY =
  /není veřejn|neověřeno|dle textu|pravděpodobně|zdroje se rozcház|uvádí i|nelze ověřit/i;

/** Řetězy alb přes šipky („→ Moby Dick → DOWN4LIFE →") jsou výpis, ne věta. */
function isArrowChain(s: string): boolean {
  return (s.match(/→/g) ?? []).length >= 2 || /^[→>]/.test(s.trim());
}

export function sentenceScore(sentence: string): number {
  let score = 0;
  for (const [re, weight] of HOOK_SIGNALS) if (re.test(sentence)) score += weight;
  if (GENERIC_PRAISE.test(sentence)) score -= 4;
  if (META_COMMENTARY.test(sentence) || isArrowChain(sentence)) score -= 8;
  // „Narodil se 29. prosince 1982…" už v hero stojí jako samostatný fakt.
  if (/^narodil se/i.test(sentence)) score -= 2;
  // Výčty v závorkách a čárkách čtou jako katalog, ne jako hák.
  const parens = (sentence.match(/\(/g) ?? []).length;
  score -= parens * 1.5;
  if ((sentence.match(/,/g) ?? []).length >= 3) score -= 1;
  if (CREDIT_DUMP.test(sentence)) score -= 2;
  // Dlouhé věty jsou v hero špatně čitelné.
  if (sentence.length > 200) score -= 2;
  if (sentence.length < 25) score -= 3;
  return score;
}

// Zkratky, za kterými tečka neznamená konec věty („ft. Calin", „např. …").
const ABBREVIATIONS = /\b(ft|feat|např|tj|tzv|atd|apod|resp|mj|č|str|vs|prod|min|max|mil|tis)\.\s/gi;

// Datum v próze: „29. prosince 1982" — za „29." věta nekončí.
const DAY_ORDINAL = /\b(\d{1,2})\.\s+(?=[a-zěščřžýáíéůúťďň])/g;

/** Rozseká kontext na věty. Závorky s tečkou nerozbíjí (jen `.`/`!`/`?` + mezera). */
export function splitSentences(text: string): string[] {
  return text
    .replace(ABBREVIATIONS, (m, abbr) => `${abbr}\u0000 `)
    .replace(DAY_ORDINAL, (m, day) => `${day}\u0000 `)
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim().replace(/\u0000/g, "."))
    .filter(Boolean);
}

/**
 * Nejsilnější věta z kontextu. Vrací null, když nic nepřekročí práh —
 * radši nic než generická nuda.
 */
/** Statistické útržky („Deezer fanoušků: 200") nejsou hák, jen šum. */
const STAT_FRAGMENT =
  /^(deezer|spotify|youtube|discogs|instagram|apple music|fanouš|posluchač|měsíč|celkem|počet)\b/i;

/** Uklidí artefakty typu „— cheb" nebo osiřelou pomlčku na konci. */
function tidySentence(s: string): string {
  return s
    .replace(/\s*[—–-]\s*[a-zěščřžýáíéůúťďň]{2,12}\s*$/i, "")
    .replace(/\s*[,;:]\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Strukturální kvalita věty pro případ, že v kontextu není žádný „tvrdý" fakt
 * (rok, ocenění, rekord). Radši konkrétní věta o původu než prázdno.
 */
function structuralScore(s: string): number {
  const words = s.split(/\s+/).filter(Boolean);
  if (words.length < 5 || words.length > 24) return -99;
  if (STAT_FRAGMENT.test(s)) return -99;
  if (CREDIT_DUMP.test(s)) return -99;
  if (META_COMMENTARY.test(s)) return -99;
  if (isArrowChain(s)) return -99;
  // Útržek, který začíná malým písmenem, je zbytek po odkazu nebo seznamu.
  if (/^[a-zěščřžýáíéůúťďň]/.test(s)) return -99;
  if (/\b[a-z0-9-]+\.(?:sk|cz|com|net|org|io)\b/i.test(s)) return -99;
  if (!/[.!?]$/.test(s)) return -99;
  if ((s.match(/\(/g) ?? []).length > 1) return -99;
  if ((s.match(/,/g) ?? []).length >= 4) return -99;

  let score = 0;
  // Vlastní jméno = konkrétno (Logic, Omsk, Milion+…).
  const properNouns = words.slice(1).filter((w) => /^[A-ZČŠŘŽĚÁÍÉŮÚĎŤŇ]/.test(w)).length;
  score += Math.min(properNouns, 3) * 2;
  if (/[—–]/ .test(s)) score += 1; // pointa nebo kontrast
  if (words.length >= 8 && words.length <= 18) score += 2;
  score -= (s.match(/,/g) ?? []).length;
  return score;
}

export function pickHookSentence(note: unknown, minScore = 3): string | null {
  if (typeof note !== "string") return null;
  const sentences = splitSentences(note).map(tidySentence).filter(Boolean);
  if (sentences.length === 0) return null;

  let bestSignal: { text: string; score: number } | null = null;
  let bestStructural: { text: string; score: number } | null = null;
  for (const s of sentences) {
    const signal = sentenceScore(s);
    if (!bestSignal || signal > bestSignal.score) bestSignal = { text: s, score: signal };
    const structural = structuralScore(s);
    if (structural > -99 && (!bestStructural || structural > bestStructural.score)) {
      bestStructural = { text: s, score: structural };
    }
  }

  const chosen =
    bestSignal && bestSignal.score >= minScore
      ? bestSignal.text
      : bestStructural && bestStructural.score >= 2
        ? bestStructural.text
        : null;
  if (!chosen) return null;
  return chosen.length > 220 ? `${chosen.slice(0, 217).trimEnd()}…` : chosen;
}

/**
 * MDX tělo → prostý text prvních odstavců. Slouží jen jako záložní zdroj
 * háku: nadpisy, odkazy a seznamy by v hero vypadaly jako rozsypaný kód.
 */
export function introFromContent(content: unknown): string | null {
  if (typeof content !== "string" || !content.trim()) return null;
  const body = content
    .replace(/^---[\s\S]*?---\s*/, "") // frontmatter
    .replace(/^#{1,6}\s+.*$/gm, "") // nadpisy
    .replace(/^>\s?/gm, "") // blockquote markery
    .replace(/^[-*+]\s+/gm, "") // odrážky
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "") // obrázky
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1") // odkazy → text
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, "") // URL
    .replace(/(?:[\w-]+\.)+(?:sk|cz|com|net|org|io|eu)\b/gi, "") // celý host, i „cz-sk-rap.webnode.cz"
    .replace(/\*{1,3}([^*]+)\*{1,3}/g, "$1") // tučné/kurzíva
    .replace(/`{1,3}([^`]+)`{1,3}/g, "$1") // code
    .replace(/^\s*(\*{3,}|-{3,})\s*$/gm, "") // oddělovače
    .replace(/[ \t]+/g, " ");
  const paragraphs = body
    .split(/\n{2,}/)
    .map((p) => p.replace(/\n/g, " ").trim())
    // Řádky složené jen z odkazu/domény nemají v hero co dělat.
    .filter((p) => !/^\W*$/.test(p))
    .filter((p) => p.length > 40);
  if (paragraphs.length === 0) return null;
  // 4 odstavce: úvodní próza + první „lidská" sekce (Než se stal rapperem…).
  return paragraphs.slice(0, 4).join(" ");
}

/** Vytáhne repliku v uvozovkách z názvu rozhovoru. */
export function extractQuotedTitle(title: string): string | null {
  const patterns = [
    /[„"“]([^„"“]{12,180})[“"“]/,
    /:?\s*"([^"]{12,180})"/,
    /„([^„“]{12,180})“/,
  ];
  for (const re of patterns) {
    const m = title.match(re);
    if (m) {
      const quote = m[1].trim().replace(/\s*\|\s*ROZHOVOR\s*$/i, "").trim();
      if (quote.length >= 12) return quote;
    }
  }
  return null;
}

/** Interview title → čitelný název pro attribuci (bez „| ROZHOVOR" a bez reklamních suffixů). */
export function cleanInterviewTitle(title: string): string {
  return title
    .replace(/\s*\|\s*ROZHOVOR\s*$/i, "")
    .replace(/\s*\((?:rozhovor|interview)[^)]*\)\s*$/i, "")
    .trim();
}

/**
 * Poskládá hero fakta. Pořadí je záměrné: věk a datum narození první
 * (nejvíc „wow, to je konkrétní"), pak odkud je, pak od kdy, pak label.
 */
export function buildArtistFacts(
  input: ArtistFactInput,
  options: { now?: Date; interviews?: LinkedInterview[] } = {},
): ArtistFacts {
  const em = (input.extraMeta ?? {}) as Record<string, unknown>;
  const now = options.now ?? new Date();
  const facts: ArtistFact[] = [];

  const birthLabel = formatBirthDate(em.birthDate);
  const age = ageFromBirthDate(em.birthDate, now);

  if (age !== null) facts.push({ key: "vek", label: "Věk", value: formatAge(age) });
  if (birthLabel) facts.push({ key: "narozeni", label: "Narozen", value: birthLabel });

  const origin = parseOrigin(em.origin, em.city);
  const sameCity = origin.place && origin.city && origin.place.includes(origin.city);
  if (origin.place && origin.city && !sameCity) {
    facts.push({
      key: "puvod",
      label: "Odkud",
      value: localizeCountry(`${origin.place} → ${origin.city}`),
    });
  } else if (origin.place && origin.lives) {
    facts.push({
      key: "puvod",
      label: "Odkud",
      value: localizeCountry(`${origin.place} · ${origin.lives}`),
    });
  } else if (origin.place || origin.city) {
    facts.push({
      key: "puvod",
      label: "Odkud",
      value: localizeCountry((origin.place ?? origin.city) as string),
    });
  }

  if (typeof em.activeSince === "string" && /\d{4}/.test(em.activeSince)) {
    facts.push({ key: "scena", label: "Na scéně od", value: em.activeSince.trim() });
  }

  if (typeof em.label === "string" && em.label.trim()) {
    facts.push({ key: "label", label: "Label", value: em.label.trim() });
  }

  // U skupin (PSH, Haha Crew…) není „vlastní jméno" nic, co by čtenáře zajímalo.
  const occupations = Array.isArray(em.occupation) ? em.occupation.map(String) : [];
  const isGroup = occupations.some((o) => /skupina|kolektiv|crew/i.test(o));
  if (!isGroup && typeof em.realName === "string" && em.realName.trim()) {
    facts.push({ key: "jmeno", label: "Vlastním jménem", value: em.realName.trim() });
  }

  // Hák: rozhovor s replikou > nejsilnější věta z kontextu > nic.
  let hook: ArtistHook | null = null;
  for (const itv of options.interviews ?? []) {
    const quote = extractQuotedTitle(itv.title);
    if (quote) {
      hook = {
        text: quote,
        kind: "quote",
        attribution: `rozhovor: ${cleanInterviewTitle(itv.title)}`,
        href: `/rozhovory/${itv.slug}`,
      };
      break;
    }
  }
  if (!hook) {
    // Poznámka je redakčnější než MDX tělo → má přednost.
    const sentence = pickHookSentence(em.note) ?? pickHookSentence(introFromContent(input.content));
    if (sentence) hook = { text: sentence, kind: "fact", attribution: "kontext profilu" };
  }

  return { facts, hook };
}

/**
 * Odstraní z kontextu větu, kterou už ukazujeme jako hák — ať se ta samá věta
 * neopakuje dvakrát pod sebou.
 */
export function stripHookFromNote(note: unknown, hook: ArtistHook | null): string | undefined {
  if (typeof note !== "string" || !note.trim()) return undefined;
  if (!hook || hook.kind !== "fact") return note;
  const haystack = note.replace(/\s+/g, " ");
  const needle = hook.text.replace(/…$/, "").replace(/\s+/g, " ").trim();
  if (!needle || !haystack.includes(needle)) return note;
  const rest = haystack.replace(needle, "").replace(/\s{2,}/g, " ").trim();
  return rest.length > 0 ? rest : undefined;
}
