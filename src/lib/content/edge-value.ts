/**
 * Hodnota vazeb a entit pro zobrazování.
 *
 * Proč to existuje: všech 66 tisíc vazeb nemá stejnou cenu. Fanouška zajímá,
 * **kdo mu dělá hudbu** a **s kým spolupracuje** — to jsou věci, které se
 * nedají uhodnout. Že rapper dělá tracky, se ví; tracky jsou komodita.
 * Databáze je ale plochá a ego-síť na profilu brala prvních 8 vazeb v pořadí
 * klíčů, takže u Calina (190 vazeb, z toho 129 tracků) ukazovala skladby
 * místo producentů a hostů.
 *
 * Pravidlo: **čím těžší je vazbu uhodnout, tím výš patří.**
 *   producent / host / jiný rapper  →  nejvýš
 *   label / lokality / scéna        →  vysoko
 *   alba                            →  střed
 *   žánry a styly                   →  nízko (každý rapper má tramp/cloud/trap)
 *   tracky                          →  nejníž (komodita)
 *   claimy a interní uzly           →  vůbec
 */

/** Hodnota vazby podle jejího typu (edge type z registru). */
export const EDGE_VALUE: Record<string, number> = {
  FEATURING: 100, // kdo s ním nahrál společnou věc
  PRODUCED: 98, // kdo mu dělá hudbu
  RELATED_ARTIST: 92, // jiní rappeři, se kterými ho scéna spojuje
  INFLUENCED_BY: 88,
  MEMBER_OF: 85,
  HAS_MEMBER: 85,
  RELEASED_BY: 80, // label
  PART_OF: 70,
  ORIGINATES_FROM: 72, // město / scéna
  BELONGS_TO_SCENE: 68,
  HAS_ALBUM: 55,
  HAS_INTERVIEW: 35,
  INTERVIEWS: 35,
  HAS_SCENE: 45,
  HAS_GENRE: 30,
  HAS_STYLE: 30,
  HAS_THEME: 20,
  HAS_MOOD: 18,
  MENTIONS: 10,
  HAS_TRACK: 5, // komodita — základ, ale nerozlišuje
  ABOUT: 4,
  SAID_BY: 4,
  SOURCED_FROM: 2,
};

/**
 * Hodnota entity jakožto souseda. Používá se tam, kde typ vazby neznáme —
 * inbound index drží jen id protistrany, ne hranu.
 */
export const ENTITY_VALUE: Record<string, number> = {
  producer: 100,
  artist: 96,
  collective: 92,
  label: 82,
  location: 74,
  scene: 68,
  album: 52,
  interview: 36,
  event: 26,
  article: 22,
  genre: 24,
  style: 24,
  theme: 14,
  mood: 12,
  track: 6,
  claim: 0, // interní, do veřejné sítě nepatří
};

/** Kolik sousedů daného typu má smysl ukázat, i když mají vysokou hodnotu. */
const TYPE_CAP: Record<string, number> = {
  track: 2,
  album: 2,
  genre: 2,
  style: 1,
  interview: 1,
  location: 1,
  label: 1,
  article: 0,
  claim: 0,
};

export interface EgoCandidate {
  id: string;
  type: string;
  /** Volitelně typ vazby, pokud ho známe (outbound). */
  edgeType?: string;
}

/**
 * Skóre kandidáta: rozhoduje hodnota vazby, jinak hodnota typu entity.
 * Track s vazbou FEATURING (host na cizí skladbě) je pořád cennější než
 * track bez vazby — proto max(), ne součet.
 */
export function egoScore(candidate: EgoCandidate): number {
  const byEdge = candidate.edgeType ? (EDGE_VALUE[candidate.edgeType] ?? 0) : 0;
  const byType = ENTITY_VALUE[candidate.type] ?? 0;
  return Math.max(byEdge, byType);
}

/**
 * Vybere sousedy pro ego-síť: nejdřív podle hodnoty, pak s limitem na typ,
 * aby mapa neukazovala pět skladeb a nic jiného.
 *
 * Vrací **stabilní** pořadí (id jako tie-break), aby se síť mezi buildy
 * neměnila a neblikala.
 */
export function selectEgoNeighbors(
  candidates: readonly EgoCandidate[],
  limit = 8,
): EgoCandidate[] {
  const seen = new Set<string>();
  const perType = new Map<string, number>();
  const ranked = [...candidates]
    .filter((c) => {
      if (!c.id || seen.has(c.id)) return false;
      seen.add(c.id);
      return (ENTITY_VALUE[c.type] ?? 0) > 0 || (c.edgeType ? (EDGE_VALUE[c.edgeType] ?? 0) > 0 : false);
    })
    .sort((a, b) => {
      const diff = egoScore(b) - egoScore(a);
      if (diff !== 0) return diff;
      return a.id.localeCompare(b.id);
    });

  const out: EgoCandidate[] = [];
  for (const c of ranked) {
    if (out.length >= limit) break;
    const cap = TYPE_CAP[c.type];
    const used = perType.get(c.type) ?? 0;
    if (cap !== undefined && used >= cap) continue;
    perType.set(c.type, used + 1);
    out.push(c);
  }
  return out;
}

/** Seřadí skupiny vazeb na profilu podle hodnoty — producenti a hosté první. */
export function sortRelationGroups<T extends { key: string; targets: readonly unknown[] }>(
  groups: readonly T[],
): T[] {
  return [...groups].sort((a, b) => {
    const va = EDGE_VALUE[a.key] ?? 0;
    const vb = EDGE_VALUE[b.key] ?? 0;
    if (vb !== va) return vb - va;
    return a.key.localeCompare(b.key);
  });
}

/** České názvy skupin pro blok „Odkazují sem". */
const INBOUND_GROUP_LABEL: Record<string, string> = {
  artist: "Rappeři",
  producer: "Producenti",
  collective: "Kolektivy",
  label: "Labely",
  location: "Lokality",
  scene: "Scény",
  album: "Alba",
  track: "Skladby",
  interview: "Rozhovory",
  article: "Články",
  event: "Akce",
  genre: "Žánry",
  style: "Styly",
  theme: "Témata",
  mood: "Nálady",
};

/** Kolik položek ukázat v jedné skupině, než se zbytek jen spočítá. */
const INBOUND_GROUP_CAP: Record<string, number> = {
  artist: 40,
  producer: 40,
  collective: 20,
  label: 20,
  location: 20,
  album: 12,
  track: 12,
  interview: 8,
  article: 8,
};

export interface InboundGroup<T> {
  type: string;
  label: string;
  /** Všechny položky — do DOM jdou vždycky, i když se vizuálně schovají. */
  items: T[];
  /** Kolik položek se vejde do viditelné části. */
  visibleCount: number;
  /** Kolik položek je schovaných za „+N dalších" (pořád v DOM). */
  hidden: number;
}

/**
 * Seskupí zpětné odkazy podle typu entity a seřadí je podle hodnoty.
 *
 * Dřív se „Odkazují sem" sypalo jako jeden plochý seznam — u Calina 190 odkazů,
 * z toho 129 skladeb. Takhle jsou nahoře rappeři, producenti a labely, skladby
 * se shrnou. Interní claimy se nezobrazují vůbec.
 */
export function groupInbound<T extends { id: string; type: string }>(
  ids: readonly string[],
  lookup: (id: string) => T | undefined,
): InboundGroup<T>[] {
  const buckets = new Map<string, T[]>();
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const entity = lookup(id);
    if (!entity) continue;
    if ((ENTITY_VALUE[entity.type] ?? 0) <= 0) continue; // claimy a spol. pryč
    const list = buckets.get(entity.type) ?? [];
    list.push(entity);
    buckets.set(entity.type, list);
  }

  return [...buckets.entries()]
    .sort((a, b) => (ENTITY_VALUE[b[0]] ?? 0) - (ENTITY_VALUE[a[0]] ?? 0))
    .map(([type, list]) => {
      const sorted = [...list].sort((x, y) => x.id.localeCompare(y.id));
      const cap = INBOUND_GROUP_CAP[type] ?? sorted.length;
      const visibleCount = Math.min(cap, sorted.length);
      return {
        type,
        label: INBOUND_GROUP_LABEL[type] ?? type,
        items: sorted,
        visibleCount,
        hidden: sorted.length - visibleCount,
      };
    });
}
