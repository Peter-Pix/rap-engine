// Typové SEO titulky pro entity. Bez suffixu "| 4rap.cz" — ten doplní
// root layout přes title.template. Cíl: dotazová intent (rapper/label/žánr)
// v titulku, ne jen holé jméno.

export interface TitleEntity {
  type: string;
  title: string;
}

const TEMPLATES: Record<string, (title: string) => string> = {
  artist: (t) => `${t} – rapper, alba, tracky a spolupráce`,
  collective: (t) => `${t} – crew, členové a alba`,
  producer: (t) => `${t} – producent, beaty a kredity`,
  label: (t) => `${t} – label, rappeři a alba`,
  location: (t) => `${t} – rapová scéna, rappeři a alba`,
  genre: (t) => `${t} – žánr, rappeři a skladby`,
  style: (t) => `${t} – styl, rappeři a skladby`,
  scene: (t) => `${t} – scéna a rappeři`,
  album: (t) => `${t} – album, tracklist a kredity`,
  track: (t) => `${t} – skladba, produkce a album`,
  interview: (t) => `${t} – rozhovor`,
};

/** Vrátí title bez brand suffixu. Neznámé typy nechá být. */
export function buildEntityTitle(entity: TitleEntity): string {
  const title = String(entity.title ?? "").trim();
  if (!title) return title;
  const fn = TEMPLATES[entity.type];
  return fn ? fn(title) : title;
}
