/**
 * „Featured tracks" — deterministický denní výběr 10 přehratelných skladeb.
 *
 * Mix: 4 nejnovější + 3 klasiky + 3 populární (podle známosti interpreta).
 * Seed je den (pevná epocha) → sada se mění denně, ale je reprodukovatelná.
 * Přehráváme jen tracky s Deezer previewem (30s) přes /api/preview/{id}.
 */

export interface FeaturedTrackTile {
  id: string;
  slug: string;
  title: string;
  deezerId: string;
  image?: string;
  artistTitle?: string;
  year?: string;
}

interface TrackEntity {
  id: string;
  type: string;
  slug: string;
  title: string;
  image?: string;
  publishedAt?: string;
  outbound?: Record<string, string[]>;
  extraMeta?: Record<string, unknown>;
}

interface AlbumEntity {
  id: string;
  type: string;
  image?: string;
  title?: string;
}

interface ArtistEntity {
  id: string;
  type: string;
  title?: string;
  image?: string;
}

type Entities = Record<string, TrackEntity | AlbumEntity | ArtistEntity>;
type Graph = Array<{ from: string; relation: string; to: string }>;

// Čistě pop/rnb/... žánry — interpret s takovým žánrem (bez rapu) se do „Dnes hrajem" nedostane.
const POP_GENRE_IDS = new Set([
  "genre_pop", "genre_rnb", "genre_soul", "genre_dance", "genre_dancehall",
  "genre_reggaeton", "genre_house", "genre_electro", "genre_electronic",
]);
const RAP_RE = /rap|hip-hop|trap|grime|drill|boom-bap|phonk|horrorcore|turntablism|mumble|gangsta|conscious|battle/;

const DAY_MS = 24 * 60 * 60 * 1000;
const EPOCH = Date.UTC(2026, 0, 1);
const SEED = 1337;

function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Index dne od pevné epochy (stabilní denní rotace). */
export function currentDay(now: number = Date.now()): number {
  return Math.floor((now - EPOCH) / DAY_MS);
}

function extractDeezerId(t: TrackEntity): string | null {
  const srcs = (t.extraMeta as { sources?: unknown } | undefined)?.sources;
  if (!Array.isArray(srcs)) return null;
  for (const s of srcs) {
    if (typeof s !== "string") continue;
    const m = s.match(/deezer\.com\/track\/(\d+)/);
    if (m) return m[1];
  }
  return null;
}

/** Deterministický výběr `count` položek z poolu pro daný den. */
function pickFromPool<T extends { id: string }>(pool: T[], count: number, day: number, salt: number): T[] {
  if (pool.length === 0) return [];
  const prng = mulberry32(SEED + salt);
  // vygeneruj deterministický "offset" pro tento den
  let offset = 0;
  for (let d = 0; d <= day; d++) offset = Math.floor(prng() * Math.max(1, pool.length));
  const out: T[] = [];
  const used = new Set<number>();
  while (out.length < count && used.size < pool.length) {
    const idx = (offset + out.length * 7 + Math.floor(prng() * pool.length)) % pool.length;
    if (used.has(idx)) continue;
    used.add(idx);
    out.push(pool[idx]);
  }
  return out;
}

export function pickFeaturedTracks(entities: Entities, graph: Graph | null): FeaturedTrackTile[] {
  const all = Object.values(entities);

  // degree interprety (pro „populární" pool)
  const degree: Record<string, number> = {};
  for (const e of graph ?? []) {
    degree[e.from] = (degree[e.from] ?? 0) + 1;
    degree[e.to] = (degree[e.to] ?? 0) + 1;
  }

  const tracks = all
    .filter((e): e is TrackEntity => e.type === "track")
    .filter((t) => Boolean(t.publishedAt))
    .map((t) => ({ id: t.id, t, deezerId: extractDeezerId(t) }))
    .filter((x): x is { id: string; t: TrackEntity; deezerId: string } => x.deezerId !== null)
    .filter((x) => {
      // jen rap — vyřaď interprety, co jsou čistě pop (Dara Rolins apod.)
      const artistId = (x.t.outbound?.HAS_ARTIST ?? [])[0];
      const genres = (entities[artistId] as (TrackEntity & { outbound?: Record<string, string[]> }) | undefined)?.outbound?.HAS_GENRE ?? [];
      const hasPop = genres.some((g) => POP_GENRE_IDS.has(g));
      const hasRap = genres.some((g) => RAP_RE.test(g));
      return hasRap && !hasPop;
    });

  if (tracks.length === 0) return [];

  const toTile = (w: { id: string; t: TrackEntity; deezerId: string }): FeaturedTrackTile => {
    const t = w.t;
    const albumId = (t.outbound?.BELONGS_TO_ALBUM ?? [])[0];
    const album = albumId ? (entities[albumId] as AlbumEntity | undefined) : undefined;
    const artistId = (t.outbound?.HAS_ARTIST ?? [])[0] ?? (t.outbound?.FEATURES ?? [])[0];
    const artist = artistId ? (entities[artistId] as ArtistEntity | undefined) : undefined;
    return {
      id: t.id,
      slug: t.slug,
      title: t.title,
      deezerId: w.deezerId,
      image: t.image ?? album?.image ?? artist?.image ?? undefined,
      artistTitle: artist?.title,
      year: t.publishedAt ? t.publishedAt.slice(0, 4) : undefined,
    };
  };

  // 3 pooly
  const newest = [...tracks].sort((a, b) => (b.t.publishedAt ?? "").localeCompare(a.t.publishedAt ?? "")).slice(0, 40);
  const classic = [...tracks].sort((a, b) => (a.t.publishedAt ?? "").localeCompare(b.t.publishedAt ?? "")).slice(0, 40);
  const popular = [...tracks]
    .sort((a, b) => {
      const da = degree[(a.t.outbound?.HAS_ARTIST ?? [])[0] ?? ""] ?? 0;
      const db = degree[(b.t.outbound?.HAS_ARTIST ?? [])[0] ?? ""] ?? 0;
      return db - da;
    })
    .slice(0, 40);

  const day = currentDay();
  const newestPick = pickFromPool(newest, 4, day, 1).map(toTile);
  const classicPick = pickFromPool(classic, 3, day, 2).map(toTile);
  const popularPick = pickFromPool(popular, 3, day, 3).map(toTile);

  // dedupe podle id (pooly se můžou překrývat)
  const seen = new Set<string>();
  const out: FeaturedTrackTile[] = [];
  for (const tile of [...newestPick, ...classicPick, ...popularPick]) {
    if (seen.has(tile.id)) continue;
    seen.add(tile.id);
    out.push(tile);
  }
  return out.slice(0, 10);
}
