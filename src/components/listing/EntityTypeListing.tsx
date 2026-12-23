import { Metadata } from "next";
import { readEntities, readInbound } from "@/lib/content/cache-reader";
import { TYPE_ROUTE_MAP, type EntityType } from "@/lib/content/constants";
import EntityListingClient from "./EntityListingClient";

const BASE_URL = "https://4rap.cz";

/**
 * ItemList JSON-LD pro rozcestníky.
 *
 * Proč: rozcestník bez strukturovaných dat je pro Google jen hromada odkazů.
 * `ItemList` mu řekne „tohle je seznam entit, v tomhle pořadí" — z toho pak
 * staví karusely a vztahuje seznam k dotazům typu „seznam českých rapperů".
 *
 * Bereme prvních 50 (stejně jako SERP nikdy neukáže víc) a escapujeme `<`,
 * aby titulek s `</script>` nerozbil stránku. (23. 12. 2026)
 */
function buildItemListJsonLd(
  type: string,
  title: string,
  items: Array<{ slug: string; title: string }>,
): string {
  const prefix = TYPE_ROUTE_MAP[type as EntityType] ?? `/${type}`;
  const payload = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: title,
    numberOfItems: items.length,
    itemListElement: items.slice(0, 50).map((e, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: e.title,
      url: `${BASE_URL}${prefix}/${e.slug}`,
    })),
  };
  return JSON.stringify(payload).replace(/</g, "\\u003c");
}

interface PageProps {
  type: string;
  title: string;
  description?: string;
}

function getCountLabel(count: number, type: string): string {
  const labels: Record<string, [string, string, string]> = {
    artist: ["interpret", "interprety", "interpretů"],
    album: ["album", "alba", "alb"],
    track: ["skladba", "skladby", "skladeb"],
    genre: ["žánr", "žánry", "žánrů"],
    style: ["styl", "styly", "stylů"],
    theme: ["téma", "témata", "témat"],
    mood: ["nálada", "nálady", "nálad"],
    scene: ["scéna", "scény", "scén"],
    label: ["label", "labely", "labelů"],
    location: ["lokalita", "lokality", "lokalit"],
    article: ["článek", "články", "článků"],
    collective: ["kolektiv", "kolektivy", "kolektivů"],
    producer: ["producent", "producenti", "producentů"],
    event: ["akce", "akce", "akcí"],
  };
  const [one, few, many] = labels[type] || ["položka", "položky", "položek"];
  if (count === 1) return one;
  if (count < 5) return few;
  return many;
}

function extractFilterOptions(entities: Record<string, any>, type: string) {
  const allGenres = new Set<string>();
  const allLabels = new Set<string>();
  const allLocations = new Set<string>();
  const allScenes = new Set<string>();
  const allStyles = new Set<string>();
  const allMoods = new Set<string>();

  for (const ent of Object.values(entities)) {
    if (ent.type !== type) continue;
    const ob = ent.outbound || {};
    (ob.HAS_GENRE || []).forEach((id: string) => {
      const g = entities[id];
      if (g) allGenres.add(JSON.stringify({ id, title: g.title }));
    });
    (ob.SIGNED_TO || []).forEach((id: string) => {
      const l = entities[id];
      if (l) allLabels.add(JSON.stringify({ id, title: l.title }));
    });
    (ob.ORIGINATES_FROM || []).forEach((id: string) => {
      const loc = entities[id];
      if (loc) allLocations.add(JSON.stringify({ id, title: loc.title }));
    });
    (ob.BELONGS_TO_SCENE || []).forEach((id: string) => {
      const s = entities[id];
      if (s) allScenes.add(JSON.stringify({ id, title: s.title }));
    });
    (ob.HAS_STYLE || []).forEach((id: string) => {
      const st = entities[id];
      if (st) allStyles.add(JSON.stringify({ id, title: st.title }));
    });
    (ob.HAS_MOOD || []).forEach((id: string) => {
      const m = entities[id];
      if (m) allMoods.add(JSON.stringify({ id, title: m.title }));
    });
  }

  const parse = (s: string) => JSON.parse(s) as { id: string; title: string };
  const sortByTitle = (a: { title: string }, b: { title: string }) => a.title.localeCompare(b.title);

  return {
    genres: Array.from(allGenres).map(parse).sort(sortByTitle),
    labels: Array.from(allLabels).map(parse).sort(sortByTitle),
    locations: Array.from(allLocations).map(parse).sort(sortByTitle),
    scenes: Array.from(allScenes).map(parse).sort(sortByTitle),
    styles: Array.from(allStyles).map(parse).sort(sortByTitle),
    moods: Array.from(allMoods).map(parse).sort(sortByTitle),
  };
}

function edgeCount(e: { outbound?: Record<string, string[]> }): number {
  let c = 0;
  for (const arr of Object.values(e.outbound ?? {})) c += arr.length;
  return c;
}

export function createListingPage({ type, title, description }: PageProps) {
  return function ListingPage() {
    const entities = readEntities();
    const inbound = readInbound() || {};
    const all = Object.values(entities || {});
    let items = all.filter((e) => e.type === type);

    // Producenti: jeden profil může mít více rolí. Zahrň i osoby s ověřeným
    // producentským kreditem, i když jejich primární typ je "artist".
    // Jinak v listingu chybí např. DJ Wich se stovkami kreditů.
    if (type === "producer") {
      const have = new Set(items.map((item) => item.id));
      for (const entity of all) {
        for (const producerId of entity.outbound?.PRODUCED_BY ?? []) {
          const producer = entities?.[producerId];
          if (producer && !have.has(producerId)) {
            items.push(producer);
            have.add(producerId);
          }
        }
      }
    }

    // Claimy: publikovat smí jen approved (kladná podmínka).
    if (type === "claim") {
      items = items.filter(
        (entity) => (entity.extraMeta as Record<string, unknown> | undefined)?.status === "approved",
      );
    } else {
      // Vyřazené záznamy nepatří do žádného veřejného výpisu.
      items = items.filter(
        (entity) => (entity.extraMeta as Record<string, unknown> | undefined)?.status !== "deprecated",
      );
    }

    // Pro locations: spočti kolik artistů na ne ukazuje (inbound HAS_RAPPER-like)
    // Přesněji — kolik artist_ entit má v extraMeta.origin / city titulek téhle lokality
    const rapperCounts: Record<string, number> = {};
    if (type === "location") {
      for (const ent of Object.values(entities || {})) {
        if (!ent.id.startsWith("artist_")) continue;
        const em = ent.extraMeta as Record<string, string> | undefined;
        const origin = em?.origin || em?.city;
        if (!origin) continue;
        rapperCounts[origin] = (rapperCounts[origin] || 0) + 1;
      }
    }

    const filters = extractFilterOptions(entities || {}, type);
    const desc = description || `${items.length} ${getCountLabel(items.length, type)}`;

    // Slim shape — vyřaď těžká pole (content/extraMeta/profile), jinak se např.
    // 7 151 tracků serializuje do HTML (~11 MB). Listing je nepotřebuje.
    const slimItem = (e: (typeof items)[number]) => {
      const em = e.extraMeta ?? {};
      const { content, extraMeta, profile, ...slim } = e;
      void content;
      void extraMeta;
      void profile;
      return {
        ...slim,
        rapperCount: type === "location" ? rapperCounts[e.title] ?? 0 : undefined,
        hasImage: type === "album" ? !!e.image : undefined,
        year: type === "album" ? (em.year as number | undefined) : undefined,
        image: type === "album" ? e.image : undefined,
      };
    };

    // Tracky: server pošle jen top 100 (podle hran), zbytek dotáhne klient
    // přes /api/listing — jinak se 7 151 tracků serializuje do HTML.
    const serverSide = type === "track";
    const itemsWithCount = serverSide
      ? [...items]
          .sort((a, b) => {
            const d = edgeCount(b) - edgeCount(a);
            if (d !== 0) return d;
            const t = a.title.localeCompare(b.title);
            if (t !== 0) return t;
            return a.id.localeCompare(b.id);
          })
          .slice(0, 100)
          .map(slimItem)
      : items.map(slimItem);

    return (
      <>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: buildItemListJsonLd(type, title, itemsWithCount),
          }}
        />
        <EntityListingClient
          title={title}
          description={desc}
          entities={itemsWithCount}
          filters={filters}
          serverSide={serverSide}
          totalCount={items.length}
        />
      </>
    );
  };
}

export function createListingMetadata(title: string, description: string): Metadata {
  return { title, description, robots: { index: true, follow: true } };
}
