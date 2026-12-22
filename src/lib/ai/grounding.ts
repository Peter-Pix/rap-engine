// ═══════════════════════════════════════════════════════════════
// VRSTVA 2 — Grounding context builder
//
// Ze schválených entit postaví kontext pro LLM.
// LLM vidí JEN tyto entity → nemá odkud vymyslet nic jiného.
// ═══════════════════════════════════════════════════════════════

import type { CacheEntities } from "@/lib/content/cache-builder";
import type { GraphEdge } from "@/lib/content/types";
import type { GroundingContext, ResolvedEntity } from "./types";

/** URL entitní stránky podle typu. */
export function entityUrl(type: string, slug: string): string {
  switch (type) {
    case "artist": return `/raperi/${slug}`;
    case "track": return `/skladby/${slug}`;
    case "album": return `/alba/${slug}`;
    case "genre": return `/zanry/${slug}`;
    case "style": return `/styly/${slug}`;
    case "theme": return `/temata/${slug}`;
    case "mood": return `/nalady/${slug}`;
    case "producer": return `/producenti/${slug}`;
    case "label": return `/labely/${slug}`;
    case "location": return `/lokality/${slug}`;
    case "article": return `/clanky/${slug}`;
    default: return `/${type}/${slug}`;
  }
}

export interface GraphIndex {
  out: Map<string, GraphEdge[]>;
  in: Map<string, GraphEdge[]>;
}

export function buildGraphIndex(graph: GraphEdge[]): GraphIndex {
  const out = new Map<string, GraphEdge[]>();
  const inp = new Map<string, GraphEdge[]>();
  for (const g of graph) {
    let a = out.get(g.from);
    if (!a) { a = []; out.set(g.from, a); }
    a.push(g);
    let b = inp.get(g.to);
    if (!b) { b = []; inp.set(g.to, b); }
    b.push(g);
  }
  return { out, in: inp };
}

function titleOf(entities: CacheEntities, id: string): string {
  return entities[id]?.title ?? id;
}

function yearOf(entities: CacheEntities, id: string): number {
  const e = entities[id];
  if (!e) return 0;
  const y = (e.extraMeta as Record<string, unknown> | undefined)?.year;
  if (typeof y === "number" && Number.isFinite(y)) return y;
  const p = parseInt(String(e.publishedAt ?? ""), 10);
  return Number.isFinite(p) ? p : 0;
}

interface LatestItem {
  id: string;
  title: string;
  type: "track" | "album";
  year: number;
  albumTitle?: string;
}

/** Nejnovější skladby a alba interpreta podle roku alba. */
function latestArtistItems(
  entities: CacheEntities,
  gi: GraphIndex,
  artistId: string,
  trackLimit = 6,
  albumLimit = 4,
): { tracks: LatestItem[]; albums: LatestItem[] } {
  const tracks: LatestItem[] = [];
  const seen = new Set<string>();
  for (const e of gi.in.get(artistId) ?? []) {
    if (e.relation !== "HAS_ARTIST") continue;
    const t = entities[e.from];
    if (!t || t.type !== "track" || seen.has(t.id)) continue;
    seen.add(t.id);
    const albumIds = ((t.outbound ?? {}) as Record<string, string[]>).BELONGS_TO_ALBUM ?? [];
    const album = albumIds.map((id) => entities[id]).find((a) => a && a.type === "album");
    const year = album ? yearOf(entities, album.id) : yearOf(entities, t.id);
    tracks.push({ id: t.id, title: t.title, type: "track", year, albumTitle: album?.title });
  }
  tracks.sort((a, b) => b.year - a.year || a.title.localeCompare(b.title, "cs"));

  const albums: LatestItem[] = [];
  const artist = entities[artistId];
  for (const id of (((artist?.outbound ?? {}) as Record<string, string[]>).HAS_ALBUM ?? [])) {
    const a = entities[id];
    if (!a || a.type !== "album") continue;
    albums.push({ id: a.id, title: a.title, type: "album", year: yearOf(entities, a.id) });
  }
  albums.sort((a, b) => b.year - a.year || a.title.localeCompare(b.title, "cs"));
  return { tracks: tracks.slice(0, trackLimit), albums: albums.slice(0, albumLimit) };
}

/**
 * Spočítá skutečné společné skladby mezi `artistId` a každým dalším umělcem.
 *
 * Spolupráce = skladba, kde je `artistId` primární interpret (HAS_ARTIST) nebo
 * host (FEATURES) A ZÁROVEŇ je tam i druhý umělec v jedné z těchto rolí.
 *
 * Toto je jediná správná definice „spolupráce" — RELATED_TO se ignoruje,
 * protože je to jen grafová blízkost (žánr, label, město…), ne feat.
 */
function computeCollabCounts(
  artistId: string,
  artistIds: Set<string>,
  entities: CacheEntities,
  gi: GraphIndex,
): Map<string, number> {
  const counts = new Map<string, number>();

  // Skladby, kde je `artistId` v nějaké roli (primární i host).
  const involved = new Set<string>();
  for (const e of [...(gi.in.get(artistId) ?? []), ...(gi.out.get(artistId) ?? [])]) {
    if (e.relation === "HAS_ARTIST" || e.relation === "FEATURES") {
      const trackId = e.from === artistId ? e.to : e.from;
      if (entities[trackId]?.type === "track") involved.add(trackId);
    }
  }
  if (involved.size === 0) return counts;

  for (const trackId of involved) {
    const tr = entities[trackId];
    if (!tr) continue;
    const ob = tr.outbound ?? {};
    const roles = new Set<string>([
      ...((ob.HAS_ARTIST as string[] | undefined) ?? []),
      ...((ob.FEATURES as string[] | undefined) ?? []),
    ]);
    for (const other of roles) {
      if (other === artistId) continue;
      if (!artistIds.has(other)) continue;
      if (!entities[other] || entities[other].type !== "artist") continue;
      counts.set(other, (counts.get(other) ?? 0) + 1);
    }
  }
  return counts;
}

/**
 * Deterministicky spočítané hodnoty — LLM je jen zopakuje.
 * Tím se číselné dotazy ("kolik", "s kým nejčastěji") nehalucinují.
 */
export function computeFacts(
  entities: CacheEntities,
  gi: GraphIndex,
  focus: ResolvedEntity[],
): string {
  const lines: string[] = [];
  for (const f of focus) {
    if (f.type !== "artist") continue;

    // Tracky, kde je interpret primary artist (HAS_ARTIST = in-hrana na artista)
    const primaryTracks = (gi.in.get(f.id) ?? []).filter((e) => e.relation === "HAS_ARTIST");
    // Feat hostování (FEATURES = in-hrana z tracku na artista)
    const feats = (gi.in.get(f.id) ?? []).filter((e) => e.relation === "FEATURES");

    lines.push(
      `${f.title}: ${primaryTracks.length} vlastních skladeb, ${feats.length} hostování v cizích skladbách.`,
    );

    // ── Skutečné spolupráce: průnik skladeb (HAS_ARTIST / FEATURES) ──────
    // POZOR: RELATED_TO je jen „podobný/spřízněný" hrana — NENÍ to feat.
    // Počítat spolupráci z RELATED_TO vede k nesmyslům (6 „spolupracovníků",
    // kteří spolu nikdy nic nenahráli). Skutečná spolupráce = sdílená skladba.
    const artistIds = new Set<string>();
    for (const id of Object.keys(entities)) {
      if (entities[id]?.type === "artist" && id !== f.id) artistIds.add(id);
    }
    const collabs = computeCollabCounts(f.id, artistIds, entities, gi);
    if (collabs.size) {
      const sorted = [...collabs.entries()].sort((a, b) => b[1] - a[1]);
      const max = sorted[0][1];
      const top = sorted.filter(([, c]) => c === max).map(([id]) => titleOf(entities, id));
      lines.push(
        `  Spolupracovníci podle společných skladeb (${sorted.length}): ${sorted
          .map(([id, c]) => `${titleOf(entities, id)} (${c} skl.)`)
          .join(", ")}.`,
      );
      lines.push(`  Nejvíc společných skladeb (${max}): ${top.join(", ")}.`);
    } else {
      lines.push("  Žádné doložené společné skladby s jiným umělcem v datech.");
    }

    const latest = latestArtistItems(entities, gi, f.id);
    if (latest.tracks.length) {
      lines.push(
        `  Nejnovější skladby: ${latest.tracks
          .map((t) => `${t.title}${t.albumTitle ? ` (${t.albumTitle}, ${t.year || "?"})` : ""}`)
          .join(", ")}.`,
      );
    }
    if (latest.albums.length) {
      lines.push(
        `  Nejnovější alba: ${latest.albums.map((a) => `${a.title} (${a.year || "?"})`).join(", ")}.`,
      );
    }
  }
  return lines.join("\n");
}

/**
 * Postaví grounding kontext z focus entit a jejich sousedů.
 * `allowedIds` = whitelist, který pak validace použije.
 */
export function buildGrounding(
  entities: CacheEntities,
  gi: GraphIndex,
  focus: ResolvedEntity[],
  opts: { maxNeighbors?: number; contentChars?: number } = {},
): GroundingContext {
  const maxNeighbors = opts.maxNeighbors ?? 40;
  const contentChars = opts.contentChars ?? 1400;

  const allowedIds = new Set<string>(focus.map((f) => f.id));
  const parts: string[] = [];

  // 1) Focus entity s obsahem
  for (const f of focus) {
    const e = entities[f.id];
    if (!e) continue;
    const url = entityUrl(e.type, e.slug);
    parts.push(
      `### ${e.title} (${e.type}, id: ${e.id})\nURL: ${url}\n${(e.content || e.description || "").slice(0, contentChars)}`,
    );
  }

  // 2) Sousedé z grafu (whitelistováni, aby LLM mohl citovat i je)
  const edges: string[] = [];
  let n = 0;
  const seen = new Set<string>();
  for (const f of focus) {
    const all = [...(gi.out.get(f.id) ?? []), ...(gi.in.get(f.id) ?? [])];
    for (const e of all) {
      if (n >= maxNeighbors) break;
      const key = `${e.from}|${e.relation}|${e.to}`;
      if (seen.has(key)) continue;
      seen.add(key);
      n++;
      const other = e.from === f.id ? e.to : e.from;
      const otherEnt = entities[other];
      if (otherEnt) {
        allowedIds.add(other);
        // Přidej i krátký popis souseda (aby LLM věděl, co to je)
        const nt = otherEnt.title;
        edges.push(`${titleOf(entities, e.from)} —[${e.relation}]→ ${titleOf(entities, e.to)}`);
        if (!parts.some((p) => p.startsWith(`### ${nt} `))) {
          parts.push(`### ${nt} (${otherEnt.type}, id: ${other})\nURL: ${entityUrl(otherEnt.type, otherEnt.slug)}\n${(otherEnt.description || "").slice(0, 200)}`);
        }
      } else {
        edges.push(`${titleOf(entities, e.from)} —[${e.relation}]→ ${titleOf(entities, e.to)}`);
      }
    }
  }

  // 3) Druhý skok pro alba: tracky alba → producenti/featy.
  //    „Kdo produkoval album X" — producent je přes track (HAS_TRACK → PRODUCED_BY),
  //    ne přímo na albu. Bez toho odpoví „nemáme" i když data existují.
  for (const f of focus) {
    if (f.type !== "album") continue;
    const albumTracks = (gi.out.get(f.id) ?? []).filter((e) => e.relation === "HAS_TRACK");
    for (const te of albumTracks) {
      const trackId = te.to;
      const trackEnt = entities[trackId];
      if (!trackEnt) continue;
      for (const pe of gi.out.get(trackId) ?? []) {
        if (pe.relation !== "PRODUCED_BY" && pe.relation !== "FEATURES") continue;
        const other = pe.to;
        const otherEnt = entities[other];
        if (!otherEnt) continue;
        if (allowedIds.has(other)) continue;
        allowedIds.add(other);
        edges.push(`${trackEnt.title} —[${pe.relation}]→ ${otherEnt.title}`);
        parts.push(`### ${otherEnt.title} (${otherEnt.type}, id: ${other})\nURL: ${entityUrl(otherEnt.type, otherEnt.slug)}\n${(otherEnt.description || "").slice(0, 200)}`);
      }
    }
  }

  // 3b) Nejnovější skladby/alba interpreta — pro follow-up "jeho nejnovější tracky".
  for (const f of focus) {
    if (f.type !== "artist") continue;
    const latest = latestArtistItems(entities, gi, f.id);
    for (const item of [...latest.tracks, ...latest.albums]) {
      const ent = entities[item.id];
      if (!ent) continue;
      if (!allowedIds.has(item.id)) {
        allowedIds.add(item.id);
        parts.push(
          `### ${ent.title} (${ent.type}, id: ${item.id})\nURL: ${entityUrl(ent.type, ent.slug)}\n${(ent.description || "").slice(0, 200)}`,
        );
      }
      edges.push(`${f.title} —[${item.type === "track" ? "HAS_ARTIST" : "HAS_ALBUM"}]→ ${ent.title}`);
    }
  }

  const allowedUrls = new Set<string>();
  for (const id of allowedIds) {
    const e = entities[id];
    if (e) allowedUrls.add(entityUrl(e.type, e.slug));
  }

  return {
    text: parts.join("\n\n"),
    edges: edges.join("\n"),
    computed: computeFacts(entities, gi, focus),
    allowedIds,
    allowedUrls,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// GLOBÁLNÍ STATISTIKY — pro agregované dotazy ("kdo má nejvíc tracků", ...)
//
// Deterministicky spočítané z grafu + entit. LLM je jen zopakuje, takže
// agregované číselné dotazy nehalucinují. Vrací kompaktní text pro DATA sekci.
// ═══════════════════════════════════════════════════════════════════════════

function topNByRelation(
  gi: GraphIndex,
  relation: string,
  entities: CacheEntities,
  targetType: string,
  n: number,
  sourceType?: string,
  filter?: (id: string) => boolean,
): { text: string; ids: string[] } {
  const counts = new Map<string, number>();
  for (const id of Object.keys(entities)) {
    if (entities[id]?.type !== targetType) continue;
    if (filter && !filter(id)) continue;
    const c = (gi.in.get(id) ?? []).filter((e) => {
      if (e.relation !== relation) return false;
      if (sourceType && entities[e.from]?.type !== sourceType) return false;
      return true;
    }).length;
    if (c > 0) counts.set(id, c);
  }
  return topN(counts, entities, n);
}

/**
 * Lokalita je "stát" (Česko/Slovensko), když region === title.
 * Takové entity vyřazujeme z agregací — scénu tvoří města, ne státy.
 */
function isCountryLocation(id: string, entities: CacheEntities): boolean {
  const e = entities[id];
  if (!e) return false;
  return e.extraMeta?.region === e.title;
}

function topN(
  counts: Map<string, number>,
  entities: CacheEntities,
  n: number,
): { text: string; ids: string[] } {
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  if (!sorted.length) return { text: "žádná data", ids: [] };
  const top = sorted.slice(0, n);
  return {
    text: top.map(([id, c]) => `${entities[id]?.title ?? id} (${c})`).join(", "),
    ids: top.map(([id]) => id),
  };
}

export interface GlobalStats {
  text: string;
  mentionedIds: string[];
}

export function computeGlobalStats(
  entities: CacheEntities,
  gi: GraphIndex,
): GlobalStats {
  const trackCountByArtist = new Map<string, number>();
  const albumCountByArtist = new Map<string, number>();

  // Počty: HAS_ARTIST (track→artist), HAS_ALBUM (artist→album)
  for (const id of Object.keys(entities)) {
    const type = entities[id]?.type;
    if (type === "artist") {
      // alba přes out HAS_ALBUM
      const hasAlbum = (gi.out.get(id) ?? []).filter((e) => e.relation === "HAS_ALBUM");
      albumCountByArtist.set(id, hasAlbum.length);
      // tracky přes in HAS_ARTIST
      const hasArtist = (gi.in.get(id) ?? []).filter((e) => e.relation === "HAS_ARTIST");
      trackCountByArtist.set(id, hasArtist.length);
    }
  }

  // Nejstarší / nejnovější album + track (podle publishedAt)
  let oldestAlbum: { id: string; d: string } | null = null;
  let newestAlbum: { id: string; d: string } | null = null;
  let oldestTrack: { id: string; d: string } | null = null;
  for (const id of Object.keys(entities)) {
    const e = entities[id];
    const d = e?.publishedAt;
    if (!d) continue;
    if (e.type === "album") {
      if (!oldestAlbum || d < oldestAlbum.d) oldestAlbum = { id, d };
      if (!newestAlbum || d > newestAlbum.d) newestAlbum = { id, d };
    } else if (e.type === "track") {
      if (!oldestTrack || d < oldestTrack.d) oldestTrack = { id, d };
    }
  }

  const topTracks = topN(trackCountByArtist, entities, 10);
  const topAlbums = topN(albumCountByArtist, entities, 10);

  // ── Další agregace ─────────────────────────────────────────────────────
  const topFeats = topNByRelation(gi, "FEATURES", entities, "artist", 10);
  const topProducers = topNByRelation(gi, "PRODUCED_BY", entities, "producer", 10, "track");
  const topLabels = topNByRelation(gi, "RELEASED_BY", entities, "label", 10, "album");
  // Lokality = jen města (státy Česko/Slovensko vyřazeny — "nejvíc umělců z Česka"
  // je nesmysl, scéna se dělí na města).
  const topLocations = topNByRelation(
    gi, "ORIGINATES_FROM", entities, "location", 10, "artist",
    (id) => !isCountryLocation(id, entities),
  );
  const topGenres = topNByRelation(gi, "HAS_GENRE", entities, "genre", 10);

  // Nejproduktivnější rok (podle publishedAt tracků a alb)
  const yearCounts = new Map<string, number>();
  for (const id of Object.keys(entities)) {
    const d = entities[id]?.publishedAt;
    if (!d) continue;
    const y = String(d).slice(0, 4);
    if (!/^\d{4}$/.test(y)) continue;
    yearCounts.set(y, (yearCounts.get(y) ?? 0) + 1);
  }
  const topYear = topN(yearCounts, entities, 3);

  const lines: string[] = [];
  lines.push(`Interpreti s nejvíce skladbami: ${topTracks.text}.`);
  lines.push(`Interpreti s nejvíce alby: ${topAlbums.text}.`);
  lines.push(`Interpreti s nejvíce hostováními (featy): ${topFeats.text}.`);
  lines.push(`Producenti s nejvíce skladbami: ${topProducers.text}.`);
  lines.push(`Labely s nejvíce alby: ${topLabels.text}.`);
  lines.push(`Lokality s nejvíce interprety: ${topLocations.text}.`);
  lines.push(`Nejzastoupenější žánry: ${topGenres.text}.`);
  lines.push(`Nejproduktivnější roky (nejvíce vydaných alb/skladeb): ${topYear.text}.`);
  if (oldestAlbum) lines.push(`Nejstarší album v DB: ${entities[oldestAlbum.id]?.title} (${oldestAlbum.d}).`);
  if (newestAlbum) lines.push(`Nejnovější album v DB: ${entities[newestAlbum.id]?.title} (${newestAlbum.d}).`);
  if (oldestTrack) lines.push(`Nejstarší skladba v DB: ${entities[oldestTrack.id]?.title} (${oldestTrack.d}).`);

  const mentionedIds = new Set<string>([
    ...topTracks.ids,
    ...topAlbums.ids,
    ...topFeats.ids,
    ...topProducers.ids,
    ...topLabels.ids,
    ...topLocations.ids,
    ...topGenres.ids,
  ]);
  if (oldestAlbum) mentionedIds.add(oldestAlbum.id);
  if (newestAlbum) mentionedIds.add(newestAlbum.id);
  if (oldestTrack) mentionedIds.add(oldestTrack.id);

  return { text: lines.join("\n"), mentionedIds: [...mentionedIds] };
}
