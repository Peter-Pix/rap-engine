import type { Metadata } from "next";
import Link from "next/link";
import { readEntities, readGraph, readGraphLayout } from "@/lib/content/cache-reader";
import { rotatePool, currentPeriod } from "@/lib/content/trending-rotation";
import { TYPE_ROUTE_MAP, type EntityType } from "@/lib/content/constants";
import { SearchBar } from "@/components/search/SearchBar";
import { isSceneCity } from "@/lib/content/scene-locations";
import { TrendingArtists, type ArtistTile } from "@/components/homepage/TrendingArtists";
import { TrendingAlbums, type AlbumTile } from "@/components/homepage/TrendingAlbums";
import { FeaturedTracks } from "@/components/homepage/FeaturedTracks";
import { pickFeaturedTracks } from "@/lib/content/featured-tracks";
import { DiscoverScene, type CityTile, type LabelTile } from "@/components/homepage/DiscoverScene";
import { RecentFeed, type FeedItem } from "@/components/homepage/RecentFeed";
import WhatsNew from "@/components/homepage/WhatsNew";
import { SubmitRapper } from "@/components/homepage/SubmitRapper";
import { JsonLd } from "@/components/seo/JsonLd";

const BASE_URL = "https://4rap.cz";

// ISR — homepage se revaliduje, aby se rotace trendingu obměnila každé 3 dny.
export const revalidate = 3600;

// ─── Types ────────────────────────────────────────────────────────────────

interface FlatEntity {
  id: string;
  type: string;
  slug: string;
  title: string;
  description?: string;
  image?: string;
  publishedAt?: string;
  profile?: Record<string, unknown>;
  outbound?: Record<string, string[]>;
}

interface Edge {
  from: string;
  relation: string;
  to: string;
}

// ─── Aggregations ─────────────────────────────────────────────────────────

function computeEdgeCounts(graph: Edge[] | null): Record<string, number> {
  const counts: Record<string, number> = {};
  if (!graph) return counts;
  for (const e of graph) {
    counts[e.from] = (counts[e.from] ?? 0) + 1;
    counts[e.to] = (counts[e.to] ?? 0) + 1;
  }
  return counts;
}

function titleById(
  entities: Record<string, FlatEntity>,
): (id: string) => string | undefined {
  return (id: string) => entities[id]?.title;
}

function buildTrendingArtists(
  entities: Record<string, FlatEntity>,
  graph: Edge[] | null,
): ArtistTile[] {
  const counts = computeEdgeCounts(graph);
  const artists = Object.values(entities).filter((e) => e.type === "artist");
  const t = titleById(entities);

  const all = artists
    .map((a) => {
      const out = a.outbound ?? {};
      const originId = out.ORIGINATES_FROM?.[0];
      const labelId = out.SIGNED_TO?.[0];

      return {
        id: a.id,
        slug: a.slug,
        title: a.title,
        image: a.image,
        originTitle: originId ? t(originId) : undefined,
        labelTitle: labelId ? t(labelId) : undefined,
        connectivity: counts[a.id] ?? 0,
      };
    })
    .filter((a) => a.connectivity > 0)
    .sort((a, b) => b.connectivity - a.connectivity);

  // Pool = 12 nejznámějších interpretů, rotujeme 6 každé 3 dny (deterministicky).
  const pool = all.slice(0, 12);
  return rotatePool(pool, 6, currentPeriod());
}

function buildTrendingAlbums(
  entities: Record<string, FlatEntity>,
  graph: Edge[] | null,
): AlbumTile[] {
  const t = titleById(entities);
  const albums = Object.values(entities).filter((e) => e.type === "album");

  const all = albums
    .filter((a) => Boolean(a.image) && Boolean(a.publishedAt))
    .map((a) => {
      const out = a.outbound ?? {};
      // Try to resolve primary artist via cached HAS_ALBUM edge (artist → album).
      // Fallback to first RELATED_ARTIST from album.outbound.
      const artistEdge = (graph ?? []).find(
        (e) => e.relation === "HAS_ALBUM" && e.to === a.id,
      );
      const artistId = artistEdge?.from ?? out.RELATED_ARTIST?.[0];
      return {
        id: a.id,
        slug: a.slug,
        title: a.title,
        image: a.image,
        publishedAt: a.publishedAt,
        artistTitle: artistId ? t(artistId) : undefined,
      };
    })
    .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));

  // Pool = 12 nejnovějších alb, rotujeme 6 každé 3 dny (deterministicky).
  const pool = all.slice(0, 12);
  return rotatePool(pool, 6, currentPeriod());
}

function buildCitiesAndLabels(
  entities: Record<string, FlatEntity>,
  graph: Edge[] | null,
): { cities: CityTile[]; labels: LabelTile[] } {
  if (!graph) return { cities: [], labels: [] };

  const artistByLocation: Record<string, number> = {};
  const artistByLabel: Record<string, number> = {};

  for (const e of graph) {
    if (e.relation === "ORIGINATES_FROM") {
      // Interpreti + producenti (lidé scény) — ne alba/labely/kolektivy.
      const fromEntity = entities[e.from];
      if (fromEntity && (fromEntity.type === "artist" || fromEntity.type === "producer")) {
        artistByLocation[e.to] = (artistByLocation[e.to] ?? 0) + 1;
      }
    }
    if (e.relation === "SIGNED_TO" || e.relation === "RELEASED_BY") {
      // Count artist→label edges (SIGNED_TO) and artist→label via RELEASED_BY.
      // Only count when the source is an artist (not album→label).
      const fromEntity = entities[e.from];
      if (fromEntity && fromEntity.type === "artist") {
        artistByLabel[e.to] = (artistByLabel[e.to] ?? 0) + 1;
      }
    }
  }

  const cities: CityTile[] = Object.entries(artistByLocation)
    .map(([id, artistCount]) => {
      const e = entities[id];
      if (!e) return null;
      // Jen města scény — vyřaď země (Česko/Slovensko) a zahraniční města.
      if (!isSceneCity(id)) return null;
      return { id, slug: e.slug, title: e.title, artistCount };
    })
    .filter((c): c is CityTile => c !== null)
    .sort((a, b) => b.artistCount - a.artistCount);

  const labels: LabelTile[] = Object.entries(artistByLabel)
    .map(([id, artistCount]) => {
      const e = entities[id];
      if (!e) return null;
      return { id, slug: e.slug, title: e.title, artistCount };
    })
    .filter((l): l is LabelTile => l !== null)
    .sort((a, b) => b.artistCount - a.artistCount);

  return { cities, labels };
}

function buildRecentFeed(entities: Record<string, FlatEntity>): FeedItem[] {
  const t = titleById(entities);
  const items: FeedItem[] = [];

  for (const e of Object.values(entities)) {
    if (e.type !== "artist" && e.type !== "album") continue;
    if (!e.publishedAt) continue;

    // For albums: try to resolve artist
    let subtitle: string | undefined;
    if (e.type === "album") {
      const out = e.outbound ?? {};
      const artistId = out.HAS_ARTIST?.[0];
      if (artistId) subtitle = t(artistId);
    }

    items.push({
      id: e.id,
      type: e.type as EntityType,
      slug: e.slug,
      title: e.title,
      publishedAt: e.publishedAt,
      subtitle,
    });
  }

  return items.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

function buildCounts(
  entities: Record<string, FlatEntity>,
  graph: Edge[] | null,
): {
  artists: number;
  albums: number;
  tracks: number;
  locations: number;
  labels: number;
  genres: number;
  edges: number;
  entities: number;
} {
  let artists = 0, albums = 0, tracks = 0, locations = 0, labels = 0, genres = 0;
  for (const e of Object.values(entities)) {
    switch (e.type) {
      case "artist": artists++; break;
      case "album": albums++; break;
      case "track": tracks++; break;
      case "location": if (isSceneCity(e.id)) locations++; break;
      case "label": labels++; break;
      case "genre": genres++; break;
    }
  }
  return {
    artists, albums, tracks, locations, labels, genres,
    edges: graph?.length ?? 0,
    entities: Object.keys(entities).length,
  };
}

/**
 * Schema.org JSON-LD for the homepage.
 *
 * Three top-level items as a @graph array:
 *   1. WebSite — marks this as the canonical homepage, with SearchAction for /hledat
 *   2. ItemList (Top Artists) — ordered list of trending artists as ListItem
 *   3. ItemList (Top Albums) — ordered list of trending albums as ListItem
 *
 * Communicates to Google: "this is a database, not a blog",
 * and gives structured navigation entry points for rich results.
 */
function buildHomeJsonLd(
  artists: ArtistTile[],
  albums: AlbumTile[],
  counts: ReturnType<typeof buildCounts>,
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@graph": [
      // ── 1. WebSite ─────────────────────────────────────────────
      {
        "@type": "WebSite",
        "@id": `${BASE_URL}/#website`,
        url: BASE_URL,
        name: "4rap.cz — Databáze českého rapu",
        alternateName: "Mapa českého a slovenského rapu",
        description:
          "Databáze a knowledge graph české a slovenské rapové scény. " +
          `${counts.artists} interpretů, ${counts.albums} alb, ${counts.edges} propojení.`,
        inLanguage: "cs",
        publisher: {
          "@type": "Organization",
          "@id": `${BASE_URL}/#org`,
          name: "4rap.cz",
          url: BASE_URL,
        },
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${BASE_URL}/hledat?q={search_term_string}`,
          },
          "query-input": "required name=search_term_string",
        },
      },

      // ── 2. ItemList: Top Artists ───────────────────────────────
      {
        "@type": "ItemList",
        "@id": `${BASE_URL}/#top-artists`,
        name: "Nejpropojenější interpreti českého a slovenského rapu",
        description:
          `Top ${artists.length} interpretů podle počtu vazeb v databázi.`,
        numberOfItems: artists.length,
        itemListOrder: "https://schema.org/ItemListOrderDescending",
        itemListElement: artists.map((a, i) => ({
          "@type": "ListItem",
          position: i + 1,
          item: {
            "@type": "MusicGroup",
            "@id": `${BASE_URL}${TYPE_ROUTE_MAP.artist}/${a.slug}`,
            name: a.title,
            url: `${BASE_URL}${TYPE_ROUTE_MAP.artist}/${a.slug}`,
          },
        })),
      },

      // ── 3. ItemList: Top Albums ────────────────────────────────
      {
        "@type": "ItemList",
        "@id": `${BASE_URL}/#top-albums`,
        name: "Nejnovější alba českého a slovenského rapu",
        description: `Top ${albums.length} alb podle data vydání.`,
        numberOfItems: albums.length,
        itemListOrder: "https://schema.org/ItemListOrderDescending",
        itemListElement: albums.map((a, i) => ({
          "@type": "ListItem",
          position: i + 1,
          item: {
            "@type": "MusicAlbum",
            "@id": `${BASE_URL}${TYPE_ROUTE_MAP.album}/${a.slug}`,
            name: a.title,
            url: `${BASE_URL}${TYPE_ROUTE_MAP.album}/${a.slug}`,
            ...(a.artistTitle ? { byArtist: { "@type": "MusicGroup", name: a.artistTitle } } : {}),
            ...(a.publishedAt ? { datePublished: a.publishedAt } : {}),
          },
        })),
      },

      // ── 4. Dataset (knowledge graph framing) ────────────────────
      {
        "@type": "Dataset",
        "@id": `${BASE_URL}/#dataset`,
        name: "4rap.cz — Databáze české a slovenské rapové scény",
        description:
          `Strukturovaná databáze ${counts.artists} interpretů, ${counts.albums} alb, ` +
          `${counts.locations} měst a ${counts.labels} labelů s ${counts.edges} explicitními vazbami.`,
        keywords: [
          "český rap",
          "slovenský rap",
          "hip hop",
          "drill",
          "trap",
          "databáze",
          "knowledge graph",
        ],
        creator: { "@id": `${BASE_URL}/#org` },
        inLanguage: "cs",
        spatialCoverage: [
          { "@type": "Country", name: "Czechia" },
          { "@type": "Country", name: "Slovakia" },
        ],
        measurementTechnique: "Manual curation with AI-assisted metadata enrichment",
      },
    ],
  };
}

// ─── Homepage ─────────────────────────────────────────────────────────────

export const metadata: Metadata = {
  robots: { index: true, follow: true },
};

export default function HomePage() {
  const entities = readEntities();
  const graph = readGraph();
  const layout = readGraphLayout();
  const artistCount = entities
    ? Object.values(entities).filter((e) => e.type === "artist").length
    : 0;
  const albumCount = entities
    ? Object.values(entities).filter((e) => e.type === "album").length
    : 0;
  const edgeCount = graph?.length ?? 0;
  if (!entities) return null;

  const trendingArtists = buildTrendingArtists(
    entities as unknown as Record<string, FlatEntity>,
    graph,
  ).slice(0, 6);

  const trendingAlbums = buildTrendingAlbums(
    entities as unknown as Record<string, FlatEntity>,
    graph,
  ).slice(0, 6);

  const featuredTracks = pickFeaturedTracks(
    entities as unknown as Parameters<typeof pickFeaturedTracks>[0],
    graph as Parameters<typeof pickFeaturedTracks>[1],
  );

  const { cities, labels } = buildCitiesAndLabels(
    entities as unknown as Record<string, FlatEntity>,
    graph,
  );

  const recentFeed = buildRecentFeed(
    entities as unknown as Record<string, FlatEntity>,
  ).slice(0, 8);

  const counts = buildCounts(
    entities as unknown as Record<string, FlatEntity>,
    graph,
  );

  const jsonLd = buildHomeJsonLd(trendingArtists, trendingAlbums, counts);

  return (
    <>
      <JsonLd data={jsonLd} />
      <main className="max-w-[1100px] mx-auto px-4 sm:px-8">

      {/* ═══════════════════════════════════════════════════════════════
         HERO — databáze, ne magazín
         ═══════════════════════════════════════════════════════════════ */}
      <section className="pt-[96px] sm:pt-[140px] pb-8 sm:pb-12 border-b border-white/[0.06] mb-10 sm:mb-16">
        {/* Brand logo — není H1, vizuální identita */}
        <div className="text-[clamp(44px,9vw,80px)] font-black tracking-tighter text-white uppercase leading-[0.85] mb-2">
          4rap<span className="text-[#c8962e]">.</span>
        </div>

        {/* H1 — silný headline pro SEO, obsahuje klíčová slova */}
        <h1 className="text-[26px] sm:text-3xl lg:text-[clamp(32px,5vw,48px)] font-black tracking-tight text-white leading-[0.95] max-w-[800px] mb-3">
          Český rap. Celá scéna. Na jednom místě.
        </h1>

        <p className="text-[15px] sm:text-base text-white/60 max-w-[600px] leading-relaxed mb-6 sm:mb-8">
          Od koho je ten beat, kdo s kým nahrál a odkud kdo je. Propletený příběh
          scény, ve kterém se dá ztratit — nebo najít přesně to, co hledáš.
        </p>

        {/* Search */}
        <div className="max-w-md mb-6 sm:mb-8">
          <SearchBar />
        </div>


      </section>

      {/* ═══════════════════════════════════════════════════════════════
         CO JE TU NOVÝHO — lidská sekce (changelog, na čem děláme)
         ═══════════════════════════════════════════════════════════════ */}
      <WhatsNew />

      {/* ═══════════════════════════════════════════════════════════════
         SÍŤ SCÉNY — hero: celá síť jako hlavní vizuál + silné CTA
         ═══════════════════════════════════════════════════════════════ */}
      {layout && (
        <section className="mb-12 sm:mb-16">
          <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0a0a0a]">
            <div className="relative h-[360px] sm:h-[460px] md:h-[520px]">
              <img
                src="/images/scene-network.jpg"
                alt="Mapa české a slovenské rapové scény"
                className="h-full w-full object-cover object-center"
              />
              <div className="pointer-events-none absolute inset-0 bg-black/30" />
            </div>

            <div className="pointer-events-none absolute inset-x-0 bottom-0 px-6 sm:px-9 pb-7 sm:pb-9">
              <p className="mb-2 text-[11px] font-mono uppercase tracking-[0.3em] text-[#c8962e]">
                Síť scény
              </p>
              <h2 className="mb-2 max-w-2xl text-2xl sm:text-4xl font-black tracking-tight text-white leading-[1.05]">
                Celá scéna je propojená
              </h2>
              <p className="mb-5 max-w-xl text-sm sm:text-base text-white/65">
                {artistCount} interpretů · {albumCount} alb ·{" "}
                {edgeCount.toLocaleString("cs-CZ")} vazeb. Featy, producenti,
                labely i města — proklikej se kýmkoliv.
              </p>
              <Link
                href="/sceny"
                className="pointer-events-auto group/cta inline-flex items-center gap-2 rounded-full bg-[#c8962e] px-7 py-3.5 text-sm sm:text-base font-bold text-black transition-colors hover:bg-[#e0a63c]"
              >
                Vstoupit do sítě
                <span className="transition-transform group-hover/cta:translate-x-1">→</span>
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* ═══════════════════════════════════════════════════════════════
         TRENDUJÍCÍ INTERPRETI
         ═══════════════════════════════════════════════════════════════ */}
      <TrendingArtists artists={trendingArtists} />

      {/* ═══════════════════════════════════════════════════════════════
         DNES HRAJEM — featured tracks (30s Deezer preview)
         ═══════════════════════════════════════════════════════════════ */}
      <FeaturedTracks tracks={featuredTracks} />

      {/* ═══════════════════════════════════════════════════════════════
         TRENDUJÍCÍ ALBA
         ═══════════════════════════════════════════════════════════════ */}
      <TrendingAlbums albums={trendingAlbums} />

      {/* ═══════════════════════════════════════════════════════════════
         CESTA MEZI RAPPERY — discovery feature (shortest path)
         ═══════════════════════════════════════════════════════════════ */}
      <section className="mb-12 sm:mb-16">
        <Link
          href="/cesta"
          className="group block rounded-2xl border p-6 sm:p-8 transition-colors"
          style={{
            borderColor: "var(--badge-border)",
            background:
              "linear-gradient(135deg, rgba(200,150,46,0.07), rgba(0,0,0,0))",
          }}
        >
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-1.5">
                <h2 className="text-lg sm:text-xl font-black tracking-tight text-white">
                  Cesta mezi rappery
                </h2>
                <span
                  className="text-[11px] font-semibold uppercase tracking-wider leading-none px-1.5 py-[3px] rounded-full border"
                  style={{
                    background: "var(--badge-bg)",
                    borderColor: "var(--badge-border)",
                    color: "var(--badge-text)",
                  }}
                >
                  Nové
                </span>
              </div>
              <p className="text-sm text-white/50 max-w-lg">
                Vyber dva interprety a zjisti, jak jsou propojení — přes featy,
                producenty, labely i scény. Nejkratší smysluplná cesta v grafu.
              </p>
            </div>
            <span className="text-sm font-bold text-[#c8962e] whitespace-nowrap group-hover:translate-x-0.5 transition-transform">
              Zkusit →
            </span>
          </div>
        </Link>
      </section>

      {/* ═══════════════════════════════════════════════════════════════
         POROVNAT RAPPERY — discovery feature (Common Ground)
         ═══════════════════════════════════════════════════════════════ */}
      <section className="mb-12 sm:mb-16">
        <Link
          href="/porovnat"
          className="group block rounded-2xl border border-white/[0.08] bg-gradient-to-br from-zinc-900/60 to-zinc-950 p-6 sm:p-8 hover:border-[#c8962e]/40 transition-colors"
        >
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-black tracking-tight text-white mb-1.5">
                Porovnat rappery
              </h2>
              <p className="text-sm text-white/50 max-w-lg">
                Vyber dva interprety a zjisti, co mají společného — žánry,
                styly, labely i města.
              </p>
            </div>
            <span className="text-sm font-bold text-[#c8962e] whitespace-nowrap group-hover:translate-x-0.5 transition-transform">
              Zkusit →
            </span>
          </div>
        </Link>
      </section>

      {/* ═══════════════════════════════════════════════════════════════
         OBJEV SCÉNU
         ═══════════════════════════════════════════════════════════════ */}
      <DiscoverScene cities={cities} labels={labels} />

      {/* ═══════════════════════════════════════════════════════════════
         POSLEDNÍ PŘIDANÉ PROFILY
         ═══════════════════════════════════════════════════════════════ */}
      <RecentFeed items={recentFeed} />

      {/* ═══════════════════════════════════════════════════════════════
         PŘIDEJ RAPPERA — crowdsourcing (schvaluje správce)
         ═══════════════════════════════════════════════════════════════ */}
      <section className="mb-16 max-w-2xl">
        <SubmitRapper />
      </section>

      {/* Nadcházející akce — dočasně skryté. 44rap je mrtvý; vlastní event
         řešení (content/events.json + Songkick) napojíme později. */}

      {/* ═══════════════════════════════════════════════════════════════
         FOOTER
         ═══════════════════════════════════════════════════════════════ */}
      <footer className="py-12 border-t border-white/[0.06] text-xs text-white/40">
        4rap<span className="text-[#c8962e]">.</span> — mapa českýho a
        slovenskýho rapu
      </footer>
    </main>
    </>
  );
}
