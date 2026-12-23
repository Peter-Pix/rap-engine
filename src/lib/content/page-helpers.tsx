import { getArtistImage } from "@/lib/content/images";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { resolveFromSlug, getRouteParamsForType } from "@/lib/content/route-resolver";
import { readEntityById, readInboundFor, readEntities } from "@/lib/content/cache-reader";
import { readIndexationCache } from "@/lib/content/cache-indexation";
import { renderMdx } from "@/lib/content/mdx";
import { getRegistryEntry } from "@/lib/content/relation-registry";
import {
  EDGE_VALUE,
  groupInbound,
  selectEgoNeighbors,
  type EgoCandidate,
} from "@/lib/content/edge-value";
import {
  getSimilarArtists,
  getRelatedEntities,
  DEFAULT_WEIGHTS,
} from "@/lib/content/graph-query";
import { TYPE_ROUTE_MAP, type EntityType } from "@/lib/content/constants";
import { readFile } from "fs/promises";
import { join } from "path";
import { existsSync, readFileSync } from "fs";
import { Tracklist } from "@/components/content/tracklist";
import { buildEntityDescription, buildEntityTitle } from "@/lib/seo/entity-title";
import { UpcomingEventsForArtist } from "@/components/content/upcoming-events";
import ArtistApplication from "@/components/content/ArtistApplication";
import { KeyTrackPlayer } from "@/components/content/key-track-player";
import { EgoNetwork } from "@/components/entity/EgoNetwork";
import Image from "next/image";
import { JsonLd } from "@/components/seo/JsonLd";
import FeedbackForm from "@/components/content/FeedbackForm";
import { EntityJumpNav } from "@/components/entity/EntityJumpNav";
import { CollapsibleSection } from "@/components/content/collapsible-section";
import { ArtistFactStrip } from "@/components/entity/artist-fact-strip";
import { buildArtistFacts, stripHookFromNote } from "@/lib/content/artist-facts";
import YoutubeEmbed from "@/components/media/YoutubeEmbed";
import { buildJsonLd, buildBreadcrumbJsonLd } from "@/lib/seo/schema-org";

// ─── Constants ────────────────────────────────────────────────────────────

/** Canonical site base URL — použito v JSON-LD @id a OG URL. */
const BASE_URL = "https://4rap.cz";

// ─── Helpers: formátování faktů a zdrojů ────────────────────────────────

/** "1985-12-04" → "4. prosince 1985" (nebo původní string, když není ISO datum). */
function formatDate(value: string | undefined): string | null {
  if (!value) return null;
  const m = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return String(value);
  const y = m[1], mo = m[2], d = m[3];
  const months = [
    "ledna", "února", "března", "dubna", "května", "června",
    "července", "srpna", "září", "října", "listopadu", "prosince",
  ];
  const mi = parseInt(mo, 10) - 1;
  if (mi < 0 || mi > 11) return `${d}.${mo}.${y}`;
  return `${parseInt(d, 10)}. ${months[mi]} ${y}`;
}

/** Sjednotí zdroje ze 3 formátů (sourceUrls list / dict / extraMeta.sourceUrl)
 *  na plochý seznam URL + lidský popisek typu zdroje. */
function extractSources(extraMeta: Record<string, any> | undefined): { url: string; label: string }[] {
  if (!extraMeta) return [];
  const out: { url: string; label: string }[] = [];
  const push = (u: unknown) => {
    if (typeof u !== "string" || !u.startsWith("http")) return;
    const url = u;
    let label = "Zdroj";
    if (url.includes("discogs.com")) label = "Discogs";
    else if (url.includes("deezer.com")) label = "Deezer";
    else if (url.includes("wikipedia.org")) label = "Wikipedia";
    else if (url.includes("musicbrainz.org")) label = "MusicBrainz";
    else if (url.includes("wikidata.org")) label = "Wikidata";
    out.push({ url, label });
  };
  // top-level sourceUrls / sourceUrl / source
  for (const key of ["sourceUrls", "sourceUrl", "sources", "source"]) {
    const v = (extraMeta as any)[key];
    if (Array.isArray(v)) v.forEach(push);
    else if (v && typeof v === "object") Object.values(v).forEach(push);
    else push(v);
  }
  // dedup podle URL
  const seen = new Set<string>();
  return out.filter((x) => {
    if (seen.has(x.url)) return false;
    seen.add(x.url);
    return true;
  });
}

/** Vizuální štítek stavu ověření entity. */
function verificationBadge(verification: string | undefined): { label: string; cls: string } | null {
  switch (verification) {
    case "verified":
      return { label: "Ověřeno", cls: "text-emerald-400/80 border-emerald-400/30" };
    case "partial":
      return { label: "Částečně ověřeno", cls: "text-amber-400/80 border-amber-400/30" };
    case "unverified":
      return { label: "Neověřeno", cls: "text-white/40 border-white/15" };
    default:
      return null;
  }
}


// ─── Types ────────────────────────────────────────────────────────────────

interface ResolvedTarget {
  id: string;
  type: string;
  slug: string;
  title: string;
  route: string;
}

// ─── Metadata ─────────────────────────────────────────────────────────────

export function generatePageMetadata(
  type: string,
  slug: string,
): Metadata | null {
  const id = resolveFromSlug(type, slug);
  if (!id) return null;
  const entity = readEntityById(id);
  if (!entity) return null;

  // Draft / stub / explicit-noindex entity = noindex, follow (Google can still
  // discover via links, ale neindexuje). Používá se pro entity bez obsahu —
  // např. tisíce skladeb importovaných z tracklistů, dokud nedostanou popis.
  const extraMeta = (entity as any).extraMeta || {};
  const isDraft = extraMeta.status === "draft" ||
                   extraMeta.isStub === true ||
                   extraMeta.noindex === true ||
                   (entity as any).status === "draft";

  // Neveřejné claimy nemají ani metadata. Vyřazené taky ne.
  if (entity.type === "claim") {
    const status = extraMeta.status;
    if (status === "deferred" || status === "draft" || status === "needs_review") {
      return null;
    }
  }
  if (extraMeta.status === "deprecated") {
    return null;
  }

  // OG image — dynamický brandovaný obrázek (1200×630) přes /og route:
  // cover/foto entity + typ + název na tmavém pozadí se zlatým akcentem.
  // Pro entity bez obrázku route vykreslí čistý textový layout.
  const ogImageUrl = `${BASE_URL}/og/${entity.type}/${entity.slug}`;
  const seoTitle = buildEntityTitle({ id: entity.id, type: entity.type, title: entity.title });
  const seoDescription = buildEntityDescription({ id: entity.id, type: entity.type, title: entity.title }) ?? entity.description;

  return {
    title: seoTitle,
    description: seoDescription || undefined,
    robots: isDraft ? { index: false, follow: true } : undefined,
    alternates: {
      canonical: `${BASE_URL}${TYPE_ROUTE_MAP[entity.type as EntityType] ?? `/${entity.type}`}/${entity.slug}`,
    },
    openGraph: {
      title: seoTitle,
      description: seoDescription || undefined,
      type: entity.type === "artist" || entity.type === "album" ? "music.song" : "article",
      ...(ogImageUrl ? { images: [{ url: ogImageUrl, alt: entity.title }] } : {}),
    },
    twitter: ogImageUrl
      ? { card: "summary_large_image", images: [ogImageUrl] }
      : undefined,
  };
}

// ─── Static Params ────────────────────────────────────────────────────────

/**
 * Prerenderuje jen indexovatelné entity (AUTHORITATIVE + INDEXABLE).
 *
 * Noindex stuby (~4 000 tracků) by statickou generaci nafoukly na 8 398
 * stránek a na Vercelu (omezená RAM) build padal OOM/timeoutem. Nejsou
 * v sitemap, takže je necháváme na on-demand rendering (`dynamicParams` je
 * defaultně true — zbylé routy se vyrenderují až při požadavku).
 *
 * Fallback: bez indexation cache (cache:build neproběhl) se prerenderuje
 * vše jako dřív.
 */
export function generatePageStaticParams(type: string) {
  const indexation = readIndexationCache();
  const indexable = indexation
    ? new Set(
        indexation.entities
          .filter(
            (e) =>
              e.type === type &&
              (e.state === "AUTHORITATIVE" || e.state === "INDEXABLE"),
          )
          .map((e) => e.slug),
      )
    : null;

  return getRouteParamsForType(type)
    .filter(({ slug }) => (indexable ? indexable.has(slug) : true))
    .map(({ slug }) => ({ slug }));
}

// ─── Helpers ──────────────────────────────────────────────────────────────

function formatTimestamp(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function getEntityLabel(type: string): string {
  const map: Record<string, string> = {
    genre: "Žánry",
    style: "Styly",
    theme: "Témata",
    mood: "Nálady",
    scene: "Scény",
    location: "Lokality",
    label: "Labely",
    artist: "Umělci",
    album: "Alba",
    track: "Skladby",
    interview: "Rozhovory",
    claim: "Tvrzení",
  };
  return map[type] ?? type;
}

// ─── Shared Page Component ────────────────────────────────────────────────

// ─── Track route index (memoizováno) ───────────────────────────────────────
// Mapa Deezer track ID / ISRC → naše route. Staví se JEDNOU za proces
// (build worker), ne per stránku. Bez memoizace je to O(n²) a shodí build.
let _trackRouteIndex: {
  deezerIdToRoute: Record<string, string>;
  isrcToRoute: Record<string, string>;
  producedDeezer: Set<string>;
  producedIsrc: Set<string>;
} | null = null;

function getTrackRouteIndex() {
  if (_trackRouteIndex) return _trackRouteIndex;
  const deezerIdToRoute: Record<string, string> = {};
  const isrcToRoute: Record<string, string> = {};
  const producedDeezer = new Set<string>();
  const producedIsrc = new Set<string>();
  const all = readEntities();
  if (all) {
    for (const e of Object.values(all)) {
      if ((e as any).type !== "track") continue;
      const route = `/skladby/${(e as any).slug}`;
      const produced = ((e as any).outbound?.PRODUCED_BY ?? []).length > 0;
      const srcs = ((e as any).extraMeta?.sources ?? []) as string[];
      for (const src of srcs) {
        const m = String(src).match(/deezer\.com\/track\/(\d+)/);
        if (m) {
          deezerIdToRoute[m[1]] = route;
          if (produced) producedDeezer.add(m[1]);
        }
      }
      const isrc = (e as any).extraMeta?.isrc;
      if (typeof isrc === "string" && isrc) {
        isrcToRoute[isrc.toUpperCase()] = route;
        if (produced) producedIsrc.add(isrc.toUpperCase());
      }
    }
  }
  _trackRouteIndex = { deezerIdToRoute, isrcToRoute, producedDeezer, producedIsrc };
  return _trackRouteIndex;
}

export async function EntityPage({
  type,
  slug,
}: {
  type: string;
  slug: string;
}): Promise<React.ReactNode> {
  const id = resolveFromSlug(type, slug);
  if (!id) notFound();

  const entity = readEntityById(id);
  if (!entity) notFound();

  // Neveřejné claimy (deferred / draft / needs_review) nesmí unikat přímou URL,
  // metadaty ani odkazem. Zobrazovat smí jen approved. Vyřazené nikdy.
  const status = (entity.extraMeta as Record<string, unknown> | undefined)?.status;
  if (entity.type === "claim") {
    if (status === "deferred" || status === "draft" || status === "needs_review") {
      notFound();
    }
  }
  if (status === "deprecated") {
    notFound();
  }

  const allEntities = readEntities();

  // ── Build entity index ───────────────────────────────────────────────
  const entityIndex: Record<string, ResolvedTarget> = {};
  if (allEntities) {
    for (const [eid, e] of Object.entries(allEntities)) {
      entityIndex[eid] = {
        id: eid,
        type: e.type,
        slug: e.slug,
        title: e.title,
        route: `${TYPE_ROUTE_MAP[e.type as EntityType] ?? `/${e.type}`}/${e.slug}`,
      };
    }
  }

  // ── Diskografie (chronologie alb) ─────────────────────────────────
  // Seřadí alba interpreta podle roku sestupně. Data z cache (bez disk I/O).
  const discography: Array<{ id: string; title: string; slug: string; year: number | null }> =
    entity.type === "artist"
      ? (entity.outbound?.HAS_ALBUM || [])
          .map((aid) => {
            const e = allEntities?.[aid] as any;
            if (!e) return null;
            const year = typeof e?.extraMeta?.year === "number" ? e.extraMeta.year : null;
            return { id: aid, title: e.title, slug: e.slug, year };
          })
          .filter((x): x is { id: string; title: string; slug: string; year: number | null } => x !== null)
          .sort((a, b) => (b.year ?? -Infinity) - (a.year ?? -Infinity))
      : [];

  // ── Rozhovory (typ: interview, kde je tento interpret host) ──────
  const interviews: Array<{ id: string; slug: string; title: string; year: string | null; channel: string | null }> =
    entity.type === "artist" && allEntities
      ? Object.values(allEntities)
          .filter((e: any) => e.type === "interview" && (e.outbound?.INTERVIEWS || []).includes(id))
          .map((e: any) => ({
            id: e.id,
            slug: e.slug,
            title: e.title,
            year: typeof e.publishedAt === "string" ? e.publishedAt.slice(0, 4) : null,
            channel: e.extraMeta?.channel || null,
          }))
          .sort((a, b) => (b.year ?? "").localeCompare(a.year ?? ""))
      : [];

  // ── Stats ────────────────────────────────────────────────────────────
  const inboundIds = readInboundFor(id);
  const totalEdges = entity.outbound
    ? Object.values(entity.outbound).reduce((sum, arr) => sum + arr.length, 0)
    : 0;
  const totalConnections = totalEdges + inboundIds.length;

  // ── Kredity interpreta: Produkoval / Nahrál / Hostoval (PR6) ────────
  let artistStats: {
    produced: number;
    recorded: number;
    featured: number;
    producedTracks: Array<{ id: string; title: string; slug: string }>;
  } | null = null;
  if (entity.type === "artist" && allEntities) {
    let produced = 0;
    let recorded = 0;
    let featured = 0;
    const producedTracks: Array<{ id: string; title: string; slug: string }> = [];
    for (const t of Object.values(allEntities) as any[]) {
      if (t.type !== "track") continue;
      const ob = t.outbound || {};
      if ((ob.PRODUCED_BY || []).includes(id)) {
        produced++;
        producedTracks.push({ id: t.id, title: t.title, slug: t.slug });
      }
      if ((ob.HAS_ARTIST || []).includes(id)) recorded++;
      if ((ob.FEATURES || []).includes(id)) featured++;
    }
    artistStats = {
      produced,
      recorded,
      featured,
      producedTracks: producedTracks.slice(0, 5),
    };
  }

  // ── Load tracklist for albums ──────────────────────────────────────
  let tracklistData: any | null = null;
  if (entity.type === "album") {
    const tracksPath = join(
      process.cwd(),
      "content/entities",
      entity.id,
      "tracks.json"
    );
    if (existsSync(tracksPath)) {
      try {
        tracklistData = JSON.parse(await readFile(tracksPath, "utf-8"));
      } catch {}
    }
  }

  // ── Load analysis for interviews (V1) ────────────────────────────────
  // Pozn.: surové přepisy (transcript.json) se už na stránce nezobrazují —
  // zkomolené ASR, interní zdroj pro extrakci claimů + kvůli autorským právům.
  let analysisData: any = null;
  if (entity.type === "interview") {
    const ap = join(process.cwd(), "content/entities", entity.id, "analysis.json");
    if (existsSync(ap)) {
      try {
        analysisData = JSON.parse(await readFile(ap, "utf-8"));
      } catch {}
    }
  }

  // ── Deezer track ID → naše track route (pro proklikání ze seznamu) ───
  // Mapu (deezerId/isrc → route) stavíme JEDNOU a memoizujeme na module-level.
  // POZOR: nestavět per stránku — iterace všech 5 778 entit pro každou ze 360
  // album stránek = O(n²) → build padal na OOM/SIGKILL (12. 10. 2026).
  const trackRoutes: Record<string, string> = {};
  let productionCoverage: { documented: number; positions: number } | null = null;
  if (entity.type === "album" && tracklistData) {
    const { deezerIdToRoute, isrcToRoute, producedDeezer, producedIsrc } = getTrackRouteIndex();
    // Fallback pro tracklisty bez Deezer URL/ISRC (např. Discogs import):
    // mapuj podle normalizovaného názvu v rámci TOHOTO alba.
    const normTitle = (s: string) =>
      String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
    const albumTracks = ((entity.outbound?.HAS_TRACK ?? []) as string[])
      .map((tid) => allEntities?.[tid] as any)
      .filter(Boolean);
    const producedByTitle = new Map<string, boolean>();
    for (const t of albumTracks) {
      producedByTitle.set(normTitle(t.title), ((t.outbound?.PRODUCED_BY ?? []).length > 0));
    }
    const titleProduced = (title: string) => {
      const nt = normTitle(title);
      for (const [key, produced] of producedByTitle) {
        if (key === nt || key.startsWith(nt) || nt.startsWith(key)) return produced;
      }
      return false;
    };

    let documented = 0;
    const rows = tracklistData.tracks ?? [];
    for (const t of rows) {
      const dzId = String(t.link ?? "").match(/track\/(\d+)/)?.[1];
      let route: string | undefined;
      if (dzId && deezerIdToRoute[dzId]) route = deezerIdToRoute[dzId];
      else if (t.isrc && isrcToRoute[String(t.isrc).toUpperCase()]) route = isrcToRoute[String(t.isrc).toUpperCase()];
      if (route) trackRoutes[String(t.position)] = route;
      const viaId =
        (dzId && producedDeezer.has(dzId)) ||
        (t.isrc && producedIsrc.has(String(t.isrc).toUpperCase()));
      if (viaId || titleProduced(t.title_original || t.title)) {
        documented++;
      }
    }
    productionCoverage = { documented, positions: rows.length };
  }

  // ── Profile & extra meta ─────────────────────────────────────────────
  const profile = entity.profile as Record<string, any> | undefined;
  const em = (entity.extraMeta ?? {}) as Record<string, string | undefined>;

  // ── Relation groups ──────────────────────────────────────────────────
  const relations: Array<{
    key: string;
    label: string;
    targets: ResolvedTarget[];
  }> = [];
  for (const [authoringKey, targetIds] of Object.entries(entity.outbound)) {
    if (!targetIds.length) continue;
    const entry = getRegistryEntry(authoringKey);
    const label = entry?.description ?? authoringKey;
    const targets = targetIds
      .map((tid) => entityIndex[tid])
      .filter(Boolean) as ResolvedTarget[];
    if (targets.length > 0) {
      relations.push({ key: authoringKey, label, targets });
    }
  }

  // Skupiny vazeb: producenti, hosté a spolupracovníci první, skladby a žánry
  // na konci. Pořadí v `outbound` je jen pořadí klíčů, ne hodnota. (23. 12. 2026)
  relations.sort((a, b) => {
    const diff = (EDGE_VALUE[b.key] ?? 0) - (EDGE_VALUE[a.key] ?? 0);
    return diff !== 0 ? diff : a.key.localeCompare(b.key);
  });

  // ── Graph queries ────────────────────────────────────────────────────
  const similar =
    entity.type === "artist"
      ? getSimilarArtists(id, DEFAULT_WEIGHTS, 0.1, 5)
      : [];
  const related = getRelatedEntities(id, 8).filter((r) => r.id !== id);

  // ── Ego-síť: jen PŘÍMÉ vazby uzlu (podobnost patří do doporučení) ──
  //
  // Ne všechny vazby mají stejnou cenu. Track je komodita — že rapper dělá
  // tracky, se ví. Producent, host a jiný rapper jsou to, co fanoušek neuhodne.
  // Dřív se bralo prvních 8 vazeb v pořadí klíčů, takže Calin (190 vazeb,
  // 129 z nich tracky) ukazoval v mapě skladby. Teď rozhoduje hodnota vazby
  // a na typ je strop, aby síť nebyla jednobarevná. (23. 12. 2026)
  const egoCandidates: EgoCandidate[] = [];
  for (const rel of relations) {
    for (const t of rel.targets) {
      // Klíče v cache jsou už normalizované edge types (HAS_ALBUM, RELEASED_BY…).
      egoCandidates.push({ id: t.id, type: t.type, edgeType: rel.key });
    }
  }
  for (const b of inboundIds) {
    const t = entityIndex[b];
    if (t) egoCandidates.push({ id: t.id, type: t.type });
  }
  const totalEgoNeighbors = new Set(egoCandidates.map((c) => c.id)).size;
  const egoNeighbors = selectEgoNeighbors(egoCandidates, 8)
    .map((c) => entityIndex[c.id])
    .filter((t): t is ResolvedTarget => Boolean(t));

  // Roster labelu: rappeři, producenti a kolektivy, kteří pod ním vydávají.
  // Bere se ze zpětných odkazů (RELEASED_BY ze strany interpreta), protože
  // label sám má v `outbound` hlavně alba.
  // „Kde není co skrývat, necháme otevřeno." Bohem bohatý profil = hodně vazeb
  // nebo dlouhý text; jen tam má smysl sekce schovávat. (23. 12. 2026)
  const isRichProfile = totalEgoNeighbors >= 100 || (entity.content?.length ?? 0) > 2500;

  const labelRoster =
    entity.type === "label"
      ? (() => {
          const seen = new Set<string>();
          return inboundIds
            .map((bid) => entityIndex[bid])
            .filter((t): t is ResolvedTarget => Boolean(t))
            .filter((t) => {
              if (!["artist", "producer", "collective"].includes(t.type)) return false;
              if (seen.has(t.id)) return false;
              seen.add(t.id);
              return true;
            })
            .sort((a, b) => a.title.localeCompare(b.title, "cs"));
        })()
      : [];

  const imageUrl =
    entity.type === "artist"
      ? getArtistImage(entity.slug)
      : entity.type === "album" && entity.image
        ? entity.image
        : null;

  // Hero fakta interpreta: věk, datum narození, odkud, od kdy, label + hák.
  // Čte se POUZE z existujících polí entity (extraMeta) a navázaných rozhovorů —
  // žádné nové faktické tvrzení. (23. 12. 2026)
  const artistFacts =
    entity.type === "artist"
      ? buildArtistFacts(
          {
            extraMeta: entity.extraMeta as Record<string, unknown> | undefined,
            title: entity.title,
            content: entity.content,
          },
          {
            interviews: (entity.outbound?.HAS_INTERVIEW ?? [])
              .map((iid: string) => entityIndex[iid])
              .filter(Boolean)
              .map((i: any) => ({ title: String(i.title ?? ""), slug: String(i.slug ?? "") }))
              .filter((i: { title: string; slug: string }) => i.title && i.slug),
          },
        )
      : null;

  // Věta, kterou ukazujeme jako hák, se v kontextu níže neopakuje.
  const artistNote =
    entity.type === "artist" ? stripHookFromNote(em.note, artistFacts?.hook ?? null) : em.note;

  // Interview: YouTube thumbnail jako pozadí (regular <img>, img.youtube.com není v remotePatterns)
  const isInterview = entity.type === "interview";
  const interviewImage = isInterview ? (entity.image ?? null) : null;
  // Dlouhé titulky rozhovorů → menší, sentence-case, čitelný řádkový proklad; krátké názvy (umělec/album) → stávající display.
  const titleClassName = isInterview
    ? "text-2xl sm:text-4xl font-bold tracking-tight text-white leading-snug break-words max-w-3xl"
    : "text-5xl sm:text-7xl font-black tracking-tighter text-white uppercase leading-[0.85] break-words max-w-3xl";

  // Schema.org JSON-LD — generuje se pro všechny indexovatelné entity (draft = null).
  const jsonLd = buildJsonLd({
    entity: {
      id: entity.id,
      type: entity.type as any,
      slug: entity.slug,
      title: entity.title,
      description: entity.description,
      image: entity.image ?? null,
      publishedAt: entity.publishedAt,
      outbound: entity.outbound as any,
      profile: (entity.profile as Record<string, unknown>) ?? null,
      extraMeta: (entity.extraMeta as Record<string, unknown>) ?? null,
      // Album tracks.json (only for album type, when loaded)
      tracks: entity.type === "album" && tracklistData ? (tracklistData as any) : null,
    },
    inboundIds,
    allEntities: allEntities as any,
    baseUrl: BASE_URL,
  });

  // BreadcrumbList — drobečková navigace pro Google (Home → sekce → entita).
  const breadcrumbLd = buildBreadcrumbJsonLd(
    entity.type,
    entity.slug,
    entity.title,
    BASE_URL,
  );

  return (
    <>
      <JsonLd data={jsonLd} />
      {breadcrumbLd && <JsonLd data={breadcrumbLd} />}
      <main className="max-w-5xl mx-auto">

      {/* ═══════════════════════════════════════════════════════════════
         HERO
         ═══════════════════════════════════════════════════════════════ */}
      {isInterview && interviewImage ? (
        <div className="relative w-full h-[240px] sm:h-[340px] overflow-hidden bg-[#0a0a0a]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={interviewImage}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover opacity-40 blur-[2px] scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0a] via-[#0a0a0a]/40 to-[#0a0a0a]/10" />
          <div className="absolute bottom-0 left-0 right-0 p-6 sm:p-10">
            <h1 className={titleClassName}>{entity.title}</h1>
          </div>
        </div>
      ) : imageUrl ? (
        <div className="relative w-full h-[400px] sm:h-[520px] overflow-hidden">
          <Image
            src={imageUrl}
            alt={entity.title}
            fill
            sizes="(max-width: 1024px) 100vw, 1024px"
            priority
            className="object-cover object-top"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0a] via-[#0a0a0a]/30 to-transparent" />
          <div className="absolute bottom-0 left-0 right-0 p-8 sm:p-12">
            <h1 className={titleClassName}>{entity.title}</h1>
          </div>
        </div>
      ) : (
        <div className="pt-24 sm:pt-32 pb-6 px-8 sm:px-12">
          <h1 className={titleClassName}>{entity.title}</h1>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
         META BAR — just text, no icons
         ═══════════════════════════════════════════════════════════════ */}
      {/* Interpret: strukturovaná fakta + hák místo šedé řádky.
          Když data nejsou, nic se nevykreslí (žádné „—"). */}
      {entity.type === "artist" && artistFacts && (artistFacts.facts.length > 0 || artistFacts.hook) ? (
        <ArtistFactStrip facts={artistFacts.facts} hook={artistFacts.hook} />
      ) : (
        (em.realName || em.origin || em.label || em.activeSince) && (
          <div className="px-8 sm:px-12 pt-6 pb-2">
            <p className="text-sm text-white/50 font-mono tracking-wide">
              {[em.realName, em.origin || em.city, em.label, em.activeSince ? `Od ${em.activeSince as string}` : null]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        )
      )}

      {/* Label: katalogová čísla a počet releasů z Discogs (doložená metadata) */}
      {entity.type === "label" && (Array.isArray(em.catalogNumbers) || em.discogsReleaseCount) && (
        <div className="px-8 sm:px-12 pt-2 pb-2">
          <p className="text-xs text-white/40 font-mono tracking-wide">
            {[
              Array.isArray(em.catalogNumbers) && em.catalogNumbers.length > 0
                ? `Katalog: ${(em.catalogNumbers as string[]).slice(0, 8).join(" · ")}${(em.catalogNumbers as string[]).length > 8 ? " …" : ""}`
                : null,
              em.discogsReleaseCount ? `Discogs: ${String(em.discogsReleaseCount)} releasů` : null,
            ]
              .filter(Boolean)
              .join("  ·  ")}
          </p>
        </div>
      )}

      {/* Artist: souhrn discografie z Discogs (data, ne plný import alb) */}
      {entity.type === "artist" && em.discography && typeof em.discography === "object" && (
        <div className="px-8 sm:px-12 pt-2 pb-2">
          <p className="text-xs text-white/40 font-mono tracking-wide">
            {(() => {
              const d = em.discography as {
                total?: number; main?: number; albums?: number; years?: [number, number] | null;
              };
              const bits = [
                d.total ? `Diskografie: ${d.total} releasů` : null,
                d.main ? `${d.main} hlavních` : null,
                d.albums ? `${d.albums} alb` : null,
                d.years ? `${d.years[0]}–${d.years[1]}` : null,
              ].filter(Boolean);
              return bits.join("  ·  ");
            })()}
          </p>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
         PULL QUOTE + DESCRIPTION (redakční souhrn — vizuálně oddělený
         od strukturovaných faktů v Info kartě; není to ověřený fakt)
         ═══════════════════════════════════════════════════════════════ */}
      {/* U interpreta s hákem je „Souhrn" jen generická věta, kterou nikdo
          nečte („dělá melodický rap a je oblíbený"). Hák ho nahradí;
          bez háku zůstává popis, aby stránka nezchudla. */}
      {entity.description && !(entity.type === "artist" && artistFacts?.hook) && (
        <div className="px-8 sm:px-12 pt-8 pb-8">
          {entity.description && (
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.25em] text-white/35 mb-2">
                Souhrn
              </p>
              <p className="text-base sm:text-lg text-white/70 leading-relaxed max-w-3xl">
                {entity.description}
              </p>
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
         POZNÁMKA / KONTEXT — doplňující redakční text (není ověřený fakt)
         ═══════════════════════════════════════════════════════════════ */}
      {artistNote && (
        <div className="px-8 sm:px-12 pb-8">
          <div className="border-l-2 border-[#c8962e]/40 pl-4 py-1">
            <p className="text-[11px] font-mono uppercase tracking-[0.25em] text-[#c8962e]/70 mb-2">
              Kontext
            </p>
            <p className="text-sm text-white/55 leading-relaxed max-w-3xl">
              {artistNote}
            </p>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
         ROZHOVOR — YouTube embed + host/interviewee (typ: interview)
         ═══════════════════════════════════════════════════════════════ */}

      {/* ═══════════════════════════════════════════════════════════════
         ROSTER LABELU — kdo pod labelem tvoří.
         Label měl 73 alb, ale žádného rappera nahoře: jména byla zahrabaná
         ve zpětných odkazech. „Kdo je v Milion+" je přitom hledaná věc.
         (23. 12. 2026)
         ═══════════════════════════════════════════════════════════════ */}
      {entity.type === "label" && labelRoster.length > 0 && (
        <div className="px-8 sm:px-12 pt-2 pb-8">
          <h2 className="text-[11px] font-mono uppercase tracking-[0.25em] text-[#c8962e]/70 mb-3">
            Kdo je pod labelem ({labelRoster.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            {labelRoster.map((member) => (
              <a
                key={member.id}
                href={member.route}
                className="group inline-flex items-baseline gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 hover:border-[#c8962e]/40 hover:bg-[#c8962e]/[0.08] transition-colors"
              >
                <span className="text-sm text-white/80 group-hover:text-white transition-colors">
                  {member.title}
                </span>
                <span className="text-[10px] font-mono uppercase tracking-wider text-white/25">
                  {getEntityLabel(member.type)}
                </span>
              </a>
            ))}
          </div>
        </div>
      )}

      {entity.type === "interview" && (
        <div className="px-8 sm:px-12 pt-2 pb-8">
          {em.youtubeId ? (
            <div className="max-w-3xl">
              <YoutubeEmbed videoId={String(em.youtubeId)} />
            </div>
          ) : null}
          <div className="mt-6 flex flex-wrap items-baseline gap-x-8 gap-y-2">
            {(entity.outbound?.INTERVIEWS || []).length > 0 && (
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-[11px] font-mono uppercase tracking-[0.25em] text-white/35">
                  S kým
                </span>
                {entity.outbound.INTERVIEWS.map((tid: string) => {
                  const t = entityIndex[tid];
                  if (!t) return null;
                  return (
                    <a key={tid} href={t.route} className="text-sm text-[#c8962e] hover:text-white transition-colors">
                      {t.title}
                    </a>
                  );
                })}
              </div>
            )}
            {em.channel ? (
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-[11px] font-mono uppercase tracking-[0.25em] text-white/35">
                  Kanál
                </span>
                <span className="text-sm text-white/70">{String(em.channel)}</span>
              </div>
            ) : null}
            {typeof em.durationSeconds === "number" && em.durationSeconds > 0 ? (
              <span className="text-sm text-white/50 font-mono">
                {Math.floor(em.durationSeconds / 60)} min
              </span>
            ) : null}
          </div>

          {/* V rozhovoru mluví o (V2 — mentions) */}
          {(entity.outbound?.MENTIONS || []).length > 0 && (
            <div className="mt-6">
              <span className="text-[11px] font-mono uppercase tracking-[0.25em] text-white/35">
                V rozhovoru mluví o
              </span>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
                {entity.outbound.MENTIONS.map((mid: string) => {
                  const t = entityIndex[mid];
                  if (!t) return null;
                  return (
                    <a key={mid} href={t.route} className="text-sm text-white/70 hover:text-white transition-colors">
                      {t.title}
                      <span className="text-white/25 ml-1.5 text-xs">{getEntityLabel(t.type)}</span>
                    </a>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
         EGO-SÍŤ — u lidí pod souhrnem; u alb až za tracklistem (PR6)
         ═══════════════════════════════════════════════════════════════ */}
      {entity.type !== "album" && egoNeighbors.length >= 3 && (
        <EgoNetwork
          centerTitle={entity.title}
          totalNeighbors={totalEgoNeighbors}
          neighbors={egoNeighbors.map((t) => ({
            id: t.id,
            type: t.type,
            title: t.title,
            route: t.route,
          }))}
        />
      )}

      {/* ═══════════════════════════════════════════════════════════════
         JUMP NAV — rychlá orientace na dlouhé stránce (auto-detekce sekcí)
         ═══════════════════════════════════════════════════════════════ */}
      <EntityJumpNav />

      {/* ═══════════════════════════════════════════════════════════════
         TWO-COLUMN LAYOUT
         ═══════════════════════════════════════════════════════════════ */}
      <div className="px-8 sm:px-12 pb-16 pt-8 grid grid-cols-1 lg:grid-cols-3 gap-x-16 gap-y-12">

        {/* ── LEFT COLUMN: Editorial Content ──────────────────────────── */}
        <div className="lg:col-span-2 space-y-12" data-jump-section data-jump-label="Profil">

          {/* MDX content first */}
          {entity.content?.trim() && (
            <div className="prose prose-invert max-w-none text-white/80">
              {renderMdx(entity.content)}
            </div>
          )}

          {/* Analýza rozhovoru (kapitoly + témata + lingvistika) */}
          {entity.type === "interview" && analysisData && (
            <section data-jump-section data-jump-label="V rozhovoru">
              {(analysisData.chapters || []).length > 0 && (
                <div className="mb-8">
                  <h2 className="text-[11px] font-mono uppercase tracking-[0.25em] text-white/40 mb-4">
                    Kapitoly
                  </h2>
                  <div className="flex flex-col gap-1">
                    {analysisData.chapters.map((ch: any, i: number) => (
                      <a
                        key={i}
                        href={`https://www.youtube.com/watch?v=${em.youtubeId}&t=${Math.floor(ch.start)}s`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group flex items-baseline gap-3 rounded px-2 py-1.5 -mx-2 hover:bg-white/[0.04] transition-colors"
                      >
                        <span className="text-[11px] font-mono text-[#c8962e]/70 tabular-nums w-12 flex-shrink-0">
                          {formatTimestamp(ch.start)}
                        </span>
                        <span className="text-sm text-white/75 group-hover:text-white transition-colors">{ch.topic}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {(analysisData.topics || []).length > 0 && (
                <div className="mb-8">
                  <h2 className="text-[11px] font-mono uppercase tracking-[0.25em] text-white/40 mb-4">
                    Hlavní témata
                  </h2>
                  <div className="space-y-2">
                    {analysisData.topics.map((t: any, i: number) => (
                      <div key={i} className="flex items-center gap-3">
                        <div className="text-sm text-white/70 flex-shrink-0 max-w-[70%] truncate">{t.topic}</div>
                        <div className="flex-1 h-1.5 rounded-full bg-white/[0.06]">
                          <div
                            className="h-1.5 rounded-full bg-[#c8962e]/70"
                            style={{ width: `${Math.min(100, t.weight ?? 0)}%` }}
                          />
                        </div>
                        <div className="text-xs font-mono text-white/40 w-10 text-right tabular-nums">
                          {t.weight ?? 0}%
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {analysisData.linguistic && (
                <div>
                  <h2 className="text-[11px] font-mono uppercase tracking-[0.25em] text-white/40 mb-3">
                    Jak mluví
                  </h2>
                  <p className="text-sm text-white/60 leading-relaxed">
                    {analysisData.linguistic.style}
                  </p>
                  {(analysisData.linguistic.top_phrases || []).length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {analysisData.linguistic.top_phrases.map((p: string, i: number) => (
                        <span key={i} className="text-xs font-mono px-2.5 py-1 rounded-full bg-white/[0.05] text-white/55 border border-white/10">
                          {p}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Tracklist for albums (from Deezer) — jediný seznam skladeb */}
          {tracklistData && (
            <section>
              {productionCoverage && (
                <p className="mb-3 text-xs text-white/45">
                  Doložená produkce:{" "}
                  <strong className="text-white/75">
                    {productionCoverage.documented} z {productionCoverage.positions}
                  </strong>{" "}
                  pozic
                  {productionCoverage.documented === 0 && (
                    <span className="text-amber-400/70"> — kredity zatím chybí, můžeš je doplnit.</span>
                  )}
                </p>
              )}
              <Tracklist data={tracklistData} albumSlug={entity.slug} trackRoutes={trackRoutes} />
            </section>
          )}

          {/* Kredity — Produkoval / Nahrál / Hostoval (PR6) */}
          {artistStats && (artistStats.produced > 0 || artistStats.recorded > 0 || artistStats.featured > 0) && (
            <CollapsibleSection label="Kredity" preview={`${artistStats.produced + artistStats.recorded + artistStats.featured} skladeb`} defaultOpen={!isRichProfile}>
              <p className="text-sm text-white/50">
                {artistStats.produced > 0 && <>Produkoval: <strong className="text-white/80">{artistStats.produced}</strong> skladeb</>}
                {artistStats.produced > 0 && artistStats.recorded > 0 && " · "}
                {artistStats.recorded > 0 && <>Nahrál: <strong className="text-white/80">{artistStats.recorded}</strong></>}
                {(artistStats.produced > 0 || artistStats.recorded > 0) && artistStats.featured > 0 && " · "}
                {artistStats.featured > 0 && <>Hostoval: <strong className="text-white/80">{artistStats.featured}</strong>×</>}
              </p>
              {artistStats.producedTracks.length > 0 && (
                <ul className="mt-3 space-y-1">
                  {artistStats.producedTracks.map((t) => (
                    <li key={t.id}>
                      <a href={`/skladby/${t.slug}`} className="text-sm text-white/65 hover:text-[#c8962e] transition-colors">
                        {t.title}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </CollapsibleSection>
          )}

          {/* Diskografie — chronologie alb interpreta (rok sestupně) */}
          {entity.type === "artist" && discography.length > 0 && (
            <section data-jump-section data-jump-label="Diskografie">
              <h2 className="text-[11px] font-mono uppercase tracking-[0.25em] text-white/40 mb-5">
                Diskografie
              </h2>
              <ol className="relative border-l border-white/10 ml-2">
                {discography.map((al, i) => (
                  <li key={al.id} className="relative pl-6 pb-5 last:pb-0">
                    <span className="absolute left-[-5px] top-1.5 w-2 h-2 rounded-full bg-[#c8962e]/70" />
                    <div className="flex items-baseline gap-3">
                      <span className="text-[11px] font-mono text-white/35 tabular-nums w-12 flex-shrink-0">
                        {al.year ?? "—"}
                      </span>
                      <a
                        href={`/alba/${al.slug}`}
                        className="text-sm text-white/75 hover:text-[#c8962e] transition-colors"
                      >
                        {al.title}
                      </a>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {/* Rozhovory s interpretem (typ: interview) */}
          {entity.type === "artist" && interviews.length > 0 && (
            <CollapsibleSection label="Rozhovory" preview={`${interviews.length} rozhovorů`} defaultOpen={!isRichProfile}>
              <div className="space-y-3">
                {interviews.map((iv) => (
                  <a
                    key={iv.id}
                    href={`/rozhovory/${iv.slug}`}
                    className="group block rounded-lg border border-white/10 hover:border-[#c8962e]/40 transition-colors px-4 py-3"
                  >
                    <div className="flex items-baseline gap-3">
                      <span className="text-xs font-mono text-white/35 tabular-nums w-12 flex-shrink-0">
                        {iv.year ?? "—"}
                      </span>
                      <span className="text-sm text-white/80 group-hover:text-[#c8962e] transition-colors">
                        {iv.title}
                      </span>
                    </div>
                    {iv.channel ? (
                      <p className="text-xs text-white/40 mt-1 ml-15">{iv.channel}</p>
                    ) : null}
                  </a>
                ))}
              </div>
            </CollapsibleSection>
          )}

          {/* Upcoming events for artists (lokální events.json) */}
          {entity.type === "artist" && (
            <UpcomingEventsForArtist artistName={entity.title} />
          )}

          {/* CTA pro interprety z města — přihláška do databáze */}
          {entity.type === "location" && (
            <ArtistApplication cityName={entity.title} />
          )}

          {/* AI editorial bloky z profile.json jsou VYPNUTÉ —
              byly to generované fráze bez zdrojů (superpower, controversy,
              generationContext...). Fakta patří do MDX, ne do profile.json. */}
          {/* ── Similar Artists ───────────────────────────────────────── */}
          {similar.length > 0 && (
            <CollapsibleSection label="Podobní" preview={`${similar.length} interpretů`} defaultOpen={!isRichProfile}>
              <div className="flex flex-wrap gap-x-6 gap-y-1">
                {similar.map((s) => {
                  const target = entityIndex[s.id];
                  if (!target) return null;
                  return (
                    <a key={s.id} href={target.route} className="text-sm text-white/60 hover:text-white transition-colors">
                      {target.title}
                    </a>
                  );
                })}
              </div>
            </CollapsibleSection>
          )}

          {/* ── Cesta v grafu (CTA) ─────────────────────────────────── */}
          {entity.type === "artist" && (
            <section>
              <a
                href={`/cesta?from=${encodeURIComponent(id)}`}
                className="inline-flex items-center gap-2 text-sm text-[#c8962e] hover:text-[#d8a53a] transition-colors"
              >
                <span className="text-base leading-none">⌁</span>
                Najdi cestu k jinému rapperovi →
              </a>
            </section>
          )}

          {/* ── Porovnej s jiným interpretem (CTA) ───────────────────── */}
          {entity.type === "artist" && (
            <section>
              <a
                href={`/porovnat?a=${encodeURIComponent(id)}`}
                className="inline-flex items-center gap-2 text-sm text-[#c8962e] hover:text-[#d8a53a] transition-colors"
              >
                <span className="text-base leading-none">⇄</span>
                Porovnej s jiným interpretem →
              </a>
            </section>
          )}

          {/* ── Related Entities ──────────────────────────────────────── */}
          {related.length > 0 && (
            <CollapsibleSection label="Související" preview={`${related.length} entit`} defaultOpen={!isRichProfile}>
              <div className="flex flex-wrap gap-x-5 gap-y-1">
                {related.map((r) => {
                  const target = entityIndex[r.id];
                  if (!target) return null;
                  return (
                    <a key={r.id} href={target.route} className="text-sm text-white/60 hover:text-white transition-colors">
                      {target.title}
                      <span className="text-white/20 ml-1.5 text-xs">{getEntityLabel(target.type)}</span>
                    </a>
                  );
                })}
              </div>
            </CollapsibleSection>
          )}

          {/* ── Tvrzení (V3 — claims o/z této entity) ─────────────────── */}
          {(() => {
            const claims = inboundIds
              .filter((bid) => entityIndex[bid]?.type === "claim")
              .map((cid) => allEntities?.[cid])
              .filter(Boolean)
              // Kladná podmínka: jen schválené claimy. Chybějící stav = skrytý.
              .filter((c: any) => c.extraMeta?.status === "approved") as any[];
            if (claims.length === 0) return null;
            return (
              <section data-jump-section data-jump-label="Tvrzení">
                <h2 className="text-[11px] font-mono uppercase tracking-[0.25em] text-white/40 mb-4">
                  Tvrzení z rozhovorů ({claims.length})
                </h2>
                <div className="space-y-3">
                  {claims.map((c) => {
                    const src = c.outbound?.SOURCED_FROM?.[0];
                    const srcTarget = src ? entityIndex[src] : null;
                    const ts = typeof c.extraMeta?.timestamp === "number" ? c.extraMeta.timestamp : null;
                    return (
                      <div key={c.id} className="rounded-lg border border-white/[0.08] bg-white/[0.02] px-4 py-3">
                        <p className="text-sm text-white/80 leading-relaxed">„{c.extraMeta?.quote}“</p>
                        <p className="text-xs text-white/45 mt-1.5">
                          {c.title}
                          {srcTarget ? (
                            <>
                              {" — "}
                              <a href={srcTarget.route} className="text-[#c8962e] hover:text-white transition-colors">{srcTarget.title}</a>
                            </>
                          ) : null}
                          {ts !== null ? ` · ${Math.floor(ts / 60)}:${String(Math.floor(ts % 60)).padStart(2, "0")}` : null}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })()}

          {/* ── Zmíněn v rozhovorech (V2 — reverse mentions) ─────────── */}
          {(() => {
            const mentionedIn = inboundIds.filter((bid) => entityIndex[bid]?.type === "interview");
            if (mentionedIn.length === 0) return null;
            return (
              <section data-jump-section data-jump-label="Zmíněn v rozhovoru">
                <h2 className="text-[11px] font-mono uppercase tracking-[0.25em] text-white/40 mb-4">
                  Zmíněn v rozhovoru ({mentionedIn.length})
                </h2>
                <div className="flex flex-wrap gap-x-5 gap-y-1">
                  {mentionedIn.map((mid) => {
                    const target = entityIndex[mid];
                    if (!target) return null;
                    return (
                      <a key={mid} href={target.route} className="text-sm text-[#c8962e] hover:text-white transition-colors">
                        {target.title}
                      </a>
                    );
                  })}
                </div>
              </section>
            );
          })()}

          {/* ── Backlinks ─────────────────────────────────────────────── */}
          {inboundIds.length > 0 && (
            <CollapsibleSection label="Odkazují sem" preview={`${inboundIds.length} odkazů`} defaultOpen={!isRichProfile}>
              {/* Seskupeno podle hodnoty vazby: rappeři, producenti a labely
                  nahoře, skladby shrnuté. Plochý seznam 190 odkazů (z toho
                  129 tracků) nikomu nepomohl. (23. 12. 2026) */}
              <div className="space-y-4">
                {groupInbound(inboundIds, (bid) => {
                  const t = entityIndex[bid];
                  return t ? { id: t.id, type: t.type, title: t.title, route: t.route } : undefined;
                }).map((group) => (
                  <div key={group.type}>
                    <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-white/25 mb-1.5">
                      {group.label}
                    </p>
                    <div className="flex flex-wrap gap-x-5 gap-y-1">
                      {group.items.slice(0, group.visibleCount).map((item) => (
                        <a
                          key={item.id}
                          href={item.route}
                          className="text-sm text-white/60 hover:text-white transition-colors"
                        >
                          {item.title}
                        </a>
                      ))}
                      {group.hidden > 0 && (
                        // Zbytek je pořád v DOM (Google ho vidí), jen složený.
                        <details className="inline-block">
                          <summary className="cursor-pointer list-none text-sm text-white/30 hover:text-white/50 [&::-webkit-details-marker]:hidden">
                            +{group.hidden} dalších
                          </summary>
                          <div className="flex flex-wrap gap-x-5 gap-y-1 mt-1 basis-full">
                            {group.items.slice(group.visibleCount).map((item) => (
                              <a
                                key={item.id}
                                href={item.route}
                                className="text-sm text-white/50 hover:text-white transition-colors"
                              >
                                {item.title}
                              </a>
                            ))}
                          </div>
                        </details>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CollapsibleSection>
          )}

          {/* ── Další krok: do sítě (mapa/graf drží pozornost) ────────── */}
          {(() => {
            const isLocation = entity.type === "location";
            const href = isLocation ? "/mapa" : "/sceny";
            const label = isLocation
              ? "Prozkoumej na mapě"
              : "Prozkoumej v síti scény";
            return (
              <section>
                <a
                  href={href}
                  className="group flex items-center justify-between gap-4 rounded-xl border border-[#c8962e]/30 bg-[#c8962e]/[0.06] px-5 py-4 hover:border-[#c8962e]/50 hover:bg-[#c8962e]/[0.12] transition-colors"
                >
                  <span className="text-sm font-medium text-white/85">{label}</span>
                  <span className="text-lg leading-none text-[#c8962e]">→</span>
                </a>
              </section>
            );
          })()}
        </div>

        {/* ── RIGHT COLUMN: Sidebar ──────────────────────────────────── */}
        <div className="space-y-10 lg:pt-1">

          {/* Info */}
          {em.realName || em.origin || em.label || em.activeSince || em.birthDate ? (
            <section data-jump-section data-jump-label="Info">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[11px] font-mono uppercase tracking-[0.25em] text-white/40">
                  Info
                </h2>
                {(() => {
                  const b = verificationBadge(em.verification);
                  return b ? (
                    <span className={`text-[10px] font-mono uppercase tracking-wider border rounded px-1.5 py-0.5 ${b.cls}`}>
                      {b.label}
                    </span>
                  ) : null;
                })()}
              </div>
              <dl className="space-y-2.5 text-sm">
                {em.realName && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-white/40">Jméno</dt>
                    <dd className="text-white/75 text-right">{em.realName as string}</dd>
                  </div>
                )}
                {em.origin && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-white/40">Původ</dt>
                    <dd className="text-white/75 text-right">{em.origin as string}</dd>
                  </div>
                )}
                {em.label && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-white/40">Label</dt>
                    <dd className="text-white/75 text-right">{em.label as string}</dd>
                  </div>
                )}
                {em.activeSince && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-white/40">Aktivní</dt>
                    <dd className="text-white/75 text-right">{em.activeSince as string}</dd>
                  </div>
                )}
                {em.birthDate && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-white/40">Narození</dt>
                    <dd className="text-white/75 text-right">{formatDate(em.birthDate) as string}</dd>
                  </div>
                )}
                {em.city && em.city !== em.origin && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-white/40">Scéna</dt>
                    <dd className="text-white/75 text-right">{em.city as string}</dd>
                  </div>
                )}
                {em.occupation && (Array.isArray(em.occupation) ? (em.occupation as string[]).length > 0 : true) && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-white/40">Role</dt>
                    <dd className="text-white/75 text-right">
                      {(Array.isArray(em.occupation) ? em.occupation : [em.occupation]).join(", ")}
                    </dd>
                  </div>
                )}
              </dl>
            </section>
          ) : null}

          {/* Zdroje — ověřitelné odkazy (Wikipedia / Discogs / Deezer / MusicBrainz) */}
          {(() => {
            const srcs = extractSources(em);
            if (srcs.length === 0) return null;
            return (
              <section data-jump-section data-jump-label="Zdroje">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-[11px] font-mono uppercase tracking-[0.25em] text-white/40">
                    Zdroje
                  </h2>
                  {(() => {
                    const b = verificationBadge(em.verification);
                    return b ? (
                      <span className={`text-[10px] font-mono uppercase tracking-wider border rounded px-1.5 py-0.5 ${b.cls}`}>
                        {b.label}
                      </span>
                    ) : null;
                  })()}
                </div>
                <ul className="space-y-1.5 text-sm">
                  {srcs.map((s, i) => (
                    <li key={i}>
                      <a
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 text-white/60 hover:text-[#c8962e] transition-colors"
                      >
                        <span className="text-[10px] font-mono uppercase tracking-wider text-white/35 border border-white/10 rounded px-1 py-0.5">
                          {s.label}
                        </span>
                        <span className="truncate max-w-[200px]">{s.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })()}

          {/* Style tags */}
          {profile?.styleTags && Array.isArray(profile.styleTags) && (profile.styleTags as string[]).length > 0 && (
            <CollapsibleSection label="Žánry" preview={`${(profile?.styleTags as string[]).length} stylů`} defaultOpen={!isRichProfile}>
              <p className="text-sm text-white/75 leading-relaxed">
                {(profile.styleTags as string[]).join(" · ")}
              </p>
            </CollapsibleSection>
          )}

          {/* Themes */}
          {profile?.themes && Array.isArray(profile.themes) && (profile.themes as string[]).length > 0 && (
            <CollapsibleSection label="Témata" preview={`${(profile?.themes as string[]).length} témat`} defaultOpen={!isRichProfile}>
              <p className="text-sm text-white/75 leading-relaxed">
                {(profile.themes as string[]).join(" · ")}
              </p>
            </CollapsibleSection>
          )}

          {/* Key Albums - cover grid with year */}
          {profile?.keyAlbums && Array.isArray(profile.keyAlbums) && (profile.keyAlbums as any[]).length > 0 && (() => {
            const albums = (profile.keyAlbums as any[]).map((album: any) => {
              if (typeof album === "string") return { title: album };
              return album;
            });

            // Find cover images for each album from allEntities
            const albumCovers: Record<string, string> = {};
            for (const album of albums) {
              if (!album.title) continue;
              const albumSlug = album.title
                .toLowerCase()
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "")
                .replace(/[^a-z0-9]+/g, "-")
                .replace(/^-|-$/g, "");
              const albumSlugNoDash = albumSlug.replace(/-/g, "");
              for (const entId of Object.keys(allEntities || {})) {
                if (entId.startsWith("album_") && entId.includes(albumSlugNoDash)) {
                  const meta = allEntities?.[entId] as any;
                  if (meta?.image) {
                    albumCovers[album.title] = meta.image;
                    break;
                  }
                }
              }
            }

            return (
              <section>
                <h2 className="text-[11px] font-mono uppercase tracking-[0.25em] text-white/40 mb-4">
                  Klíčová alba
                </h2>
                <div className="grid grid-cols-2 gap-3">
                  {albums.slice(0, 4).map((album: any, i: number) => {
                    const cover = albumCovers[album.title];
                    const albumSlug = (album.title || "")
                      .toLowerCase()
                      .normalize("NFD")
                      .replace(/[\u0300-\u036f]/g, "")
                      .replace(/[^a-z0-9]+/g, "-")
                      .replace(/^-|-$/g, "");

                    return (
                      <a
                        key={i}
                        href={`/alba/${albumSlug}`}
                        className="group block"
                      >
                        <div className="aspect-square rounded-sm overflow-hidden bg-white/[0.04] mb-2 relative">
                          {cover ? (
                            <img
                              src={cover}
                              alt={album.title}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-xs text-white/20 font-mono uppercase">
                              {album.year || "—"}
                            </div>
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                        </div>
                        <div className="text-xs font-semibold text-white truncate">
                          {album.title}
                        </div>
                        {album.year && (
                          <div className="text-[11px] font-mono text-white/40 mt-0.5">
                            {album.year}
                          </div>
                        )}
                      </a>
                    );
                  })}
                </div>
              </section>
            );
          })()}

          {/* Key Tracks - interactive list with preview */}
          {profile?.keyTracks && Array.isArray(profile.keyTracks) && (profile.keyTracks as string[]).length > 0 && (() => {
            // Find artist albums from relations FIRST (před čtením z disku).
            // Původní kód četl tracks.json pro VŠECH 604 alb synchronně
            // (existsSync + readFileSync + JSON.parse) na každé artist stránce —
            // to byl bottleneck obřích stránek (Yzomandias 271 tracků) a příčina
            // build timeout/OOM. Teď čteme jen alba daného artisty. (11. 10. 2026)
            const artistId = id; // current entity id
            const relatedAlbums = (entity.outbound?.ALBUMS || []) as string[];
            const artistAlbums = relatedAlbums.length > 0
              ? relatedAlbums
              : Object.keys(allEntities || {}).filter((eid) => {
                  if (!eid.startsWith("album_")) return false;
                  const meta = allEntities?.[eid] as any;
                  return (meta?.outbound?.ARTISTS || []).includes(artistId);
                });

            // Read tracks.json only for this artist's albums.
            const trackPreviewMap: Record<string, { deezerId?: string; isrc?: string }> = {};
            for (const albumId of artistAlbums) {
              const tracksPath = join(process.cwd(), "content/entities", albumId, "tracks.json");
              if (!existsSync(tracksPath)) continue;
              let tracksData: any = null;
              try {
                tracksData = JSON.parse(readFileSync(tracksPath, "utf-8"));
              } catch {}
              if (!tracksData) continue;
              for (const t of (tracksData.tracks || [])) {
                const title = t.title_original || t.title;
                if (title) {
                  // Deezer track ID z linku — pro preview proxy (URL v datech
                  // expiruje, proto přehráváme přes /api/preview/{id}).
                  const dzId = String(t.link || "").match(/track\/(\d+)/)?.[1];
                  trackPreviewMap[title.toLowerCase()] = {
                    deezerId: dzId,
                    isrc: t.isrc,
                  };
                }
              }
            }

            return (
              <section>
                <h2 className="text-[11px] font-mono uppercase tracking-[0.25em] text-white/40 mb-4">
                  Klíčové tracky
                </h2>
                <ol className="space-y-1">
                  {(profile.keyTracks as string[]).slice(0, 6).map((trackTitle: string, i: number) => {
                    const track = trackPreviewMap[trackTitle.toLowerCase()];
                    return (
                      <li key={i} className="flex items-center gap-3 py-1.5 group">
                        <span className="text-[11px] font-mono text-white/30 w-5 tabular-nums">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span className="text-sm text-white/85 flex-1 truncate">
                          {trackTitle}
                        </span>
                        {track?.deezerId && <KeyTrackPlayer title={trackTitle} deezerId={track.deezerId} id={`${id}-${i}`} />}
                      </li>
                    );
                  })}
                </ol>
              </section>
            );
          })()}

          {/* Graph stats */}
          <section>
            <h2 className="text-[11px] font-mono uppercase tracking-[0.25em] text-white/40 mb-4">
              V síti
            </h2>
            <p className="text-sm text-white/50">{totalConnections} vazeb · {inboundIds.length} odkazů</p>
          </section>

          {/* Relations */}
          {relations.length > 0 && (
            <section>
              <h2 className="text-[11px] font-mono uppercase tracking-[0.25em] text-white/40 mb-4">
                Vazby
              </h2>
              <div className="space-y-3">
                {relations.map(({ key, label, targets }) => (
                  <div key={key}>
                    <dt className="text-white/30 text-[11px] font-mono uppercase tracking-wide mb-1.5">
                      {label}
                    </dt>
                    <dd className="flex flex-wrap gap-x-2">
                      {targets.map((t, i) => (
                        <span key={t.id}>
                          <a href={t.route} className="text-sm text-white/60 hover:text-white transition-colors">
                            {t.title}
                          </a>
                          {i < targets.length - 1 && <span className="text-white/20 ml-1">·</span>}
                        </span>
                      ))}
                    </dd>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Nahlášení chyby / doplnění — jediná cesta, jak z webu dostat zpětnou vazbu */}
      {entity.type === "album" && egoNeighbors.length >= 3 && (
        <EgoNetwork
          centerTitle={entity.title}
          totalNeighbors={totalEgoNeighbors}
          neighbors={egoNeighbors.map((t) => ({ id: t.id, type: t.type, title: t.title, route: t.route }))}
        />
      )}
      <div className="mt-12 pt-8 border-t border-white/[0.06]">
        <FeedbackForm
          entityId={entity.id}
          entityTitle={entity.title}
          entityUrl={`${TYPE_ROUTE_MAP[entity.type as EntityType] ?? `/${entity.type}`}/${entity.slug}`}
        />
      </div>
    </main>
    </>
  );
}