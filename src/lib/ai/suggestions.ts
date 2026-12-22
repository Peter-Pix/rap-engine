// Deterministické návrhy pro "Zeptej se databáze".
// Cíl: vést uživatele hlouběji do grafu a neopakovat už položené otázky.

export interface AskSuggestion {
  label: string;
  icon: string;
}

export interface SuggestionSource {
  title: string;
  type: string;
}

export interface SuggestionTurn {
  question: string;
  sources: SuggestionSource[];
}

const INITIAL: AskSuggestion[] = [
  { label: "Kdo je Smack?", icon: "🎤" },
  { label: "S kým nejčastěji spolupracoval Yzomandias?", icon: "🤝" },
  { label: "Kolik alb má Ektor?", icon: "💿" },
  { label: "Kteří rappeři jsou z Brna?", icon: "📍" },
  { label: "Nejstarší album v databázi?", icon: "🕰️" },
  { label: "Kdo produkoval album Tetris?", icon: "🎛️" },
];

const GENERIC: AskSuggestion[] = [
  { label: "Kdo má nejvíc alb?", icon: "💿" },
  { label: "Kteří rappeři spolu nejvíc spolupracují?", icon: "🤝" },
  { label: "Nejstarší album v databázi?", icon: "🕰️" },
  { label: "Kteří rappeři jsou z Brna?", icon: "📍" },
  { label: "Jaké žánry jsou v databázi?", icon: "🎚️" },
  { label: "Kdo má nejvíc skladeb?", icon: "🎵" },
  { label: "Kteří producenti mají nejvíc kreditů?", icon: "🎛️" },
  { label: "Které labely vydaly nejvíc alb?", icon: "🏷️" },
];

function norm(s: string): string {
  return (s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function pick(candidates: AskSuggestion[], asked: Set<string>, max: number): AskSuggestion[] {
  const out: AskSuggestion[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    const key = norm(c.label);
    if (!key || seen.has(key) || asked.has(key)) continue;
    seen.add(key);
    out.push(c);
    if (out.length >= max) break;
  }
  return out;
}

function genericFrom(turns: SuggestionTurn[], asked: Set<string>, max: number): AskSuggestion[] {
  const offset = turns.length % GENERIC.length;
  const rotated = [...GENERIC.slice(offset), ...GENERIC.slice(0, offset)];
  return pick(rotated, asked, max);
}

/**
 * Návrhy po odpovědi. Primární zdroj určí typ follow-upů; generické otázky
 * se přidají, pokud je málo specifických nebo se specifické už ptal.
 */
export function getFollowUpSuggestions(turns: SuggestionTurn[], max = 4): AskSuggestion[] {
  const asked = new Set(turns.map((t) => norm(t.question)));
  const last = [...turns].reverse().find((t) => t.sources && t.sources.length > 0);
  const primary =
    last?.sources.find((s) => ["artist", "album", "track", "label", "producer", "collective"].includes(s.type)) ??
    last?.sources[0];
  const candidates: AskSuggestion[] = [];

  if (primary) {
    const name = primary.title;
    if (["artist", "collective"].includes(primary.type)) {
      candidates.push(
        { label: `Jaká alba ${name} vydal?`, icon: "💿" },
        { label: `S kým nejvíc spolupracoval ${name}?`, icon: "🤝" },
        { label: `Kolik skladeb má ${name}?`, icon: "🎵" },
        { label: `Odkud je ${name}?`, icon: "📍" },
        { label: `Jaké žánry dělá ${name}?`, icon: "🎚️" },
      );
    } else if (primary.type === "album") {
      candidates.push(
        { label: `Kdo produkoval album ${name}?`, icon: "🎛️" },
        { label: `Kteří hosté jsou na albu ${name}?`, icon: "🤝" },
        { label: `Jaké skladby jsou na albu ${name}?`, icon: "🎵" },
        { label: `Kdy vyšlo album ${name}?`, icon: "🕰️" },
      );
    } else if (primary.type === "track") {
      candidates.push(
        { label: `Kdo produkoval skladbu ${name}?`, icon: "🎛️" },
        { label: `Na jakém albu vyšla ${name}?`, icon: "💿" },
        { label: `Kteří interpreti hostují v ${name}?`, icon: "🤝" },
      );
    } else if (primary.type === "label") {
      candidates.push(
        { label: `Kteří rappeři jsou na labelu ${name}?`, icon: "🎤" },
        { label: `Jaká alba label ${name} vydal?`, icon: "💿" },
        { label: `Kdo z labelu ${name} má nejvíc skladeb?`, icon: "🎵" },
      );
    } else if (primary.type === "producer") {
      candidates.push(
        { label: `Co produkoval ${name}?`, icon: "🎛️" },
        { label: `S kým ${name} spolupracoval?`, icon: "🤝" },
        { label: `Kolik skladeb ${name} produkoval?`, icon: "🎵" },
      );
    }
  }

  const specific = pick(candidates, asked, max);
  if (specific.length >= max) return specific;
  const generic = genericFrom(turns, new Set([...asked, ...specific.map((s) => norm(s.label))]), max - specific.length);
  return [...specific, ...generic];
}

export function getInitialSuggestions(): AskSuggestion[] {
  return INITIAL;
}
