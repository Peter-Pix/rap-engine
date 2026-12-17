import { readEntities } from "@/lib/content/cache-reader";
import { normalizeSearchText, searchTitleRank } from "@/lib/search";

/**
 * GET /api/listing — server-side vyhledávání + filtrování + řazení entity.
 *
 * Používá se pro velké listingy (tracky), aby se 7 151 entit neserializovalo
 * do HTML — klient dotáhne výsledky na vyžádání.
 *
 * Params:
 *   type      entity type (výchozí "track")
 *   q         fulltext (title + description)
 *   genres|styles|moods|labels|locations|scenes   id filtru (čárkou oddělené)
 *   limit     max položek (výchozí 10000)
 *   offset    offset pro stránkování
 *
 * Response: { items: SlimEntity[], total: number }
 */

function edgeCount(e: { outbound?: Record<string, string[]> }): number {
  let c = 0;
  for (const arr of Object.values(e.outbound ?? {})) c += arr.length;
  return c;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const type = url.searchParams.get("type") ?? "track";
  const q = normalizeSearchText(url.searchParams.get("q") ?? "");
  const rawLimit = Number(url.searchParams.get("limit") ?? "10000");
  const rawOffset = Number(url.searchParams.get("offset") ?? "0");
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 10000) : 10000;
  const offset = Number.isFinite(rawOffset) ? Math.max(Math.trunc(rawOffset), 0) : 0;
  const cat = (n: string) =>
    (url.searchParams.get(n) ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

  const genres = cat("genres");
  const styles = cat("styles");
  const moods = cat("moods");
  const labels = cat("labels");
  const locations = cat("locations");
  const scenes = cat("scenes");

  const entities = readEntities();
  if (!entities) return Response.json({ items: [], total: 0 });

  let items = Object.values(entities).filter((e) => e.type === type);

  const anyFilter =
    genres.length || styles.length || moods.length || labels.length || locations.length || scenes.length;
  if (anyFilter) {
    items = items.filter((e) => {
      const ob = e.outbound ?? {};
      const ids = new Set<string>([
        ...(ob.HAS_GENRE ?? []),
        ...(ob.SIGNED_TO ?? []),
        ...(ob.ORIGINATES_FROM ?? []),
        ...(ob.BELONGS_TO_SCENE ?? []),
        ...(ob.HAS_STYLE ?? []),
        ...(ob.HAS_MOOD ?? []),
      ]);
      if (genres.length && !genres.some((id) => ids.has(id))) return false;
      if (styles.length && !styles.some((id) => ids.has(id))) return false;
      if (moods.length && !moods.some((id) => ids.has(id))) return false;
      if (labels.length && !labels.some((id) => ids.has(id))) return false;
      if (locations.length && !locations.some((id) => ids.has(id))) return false;
      if (scenes.length && !scenes.some((id) => ids.has(id))) return false;
      return true;
    });
  }

  if (q) {
    items = items.filter((e) =>
      [e.title, e.description]
        .some((value) => normalizeSearchText(value).includes(q)),
    );
  }

  items.sort((a, b) => {
    if (q) {
      const relevance = searchTitleRank(a.title, q) - searchTitleRank(b.title, q);
      if (relevance !== 0) return relevance;
    }
    const d = edgeCount(b) - edgeCount(a);
    if (d !== 0) return d;
    const t = a.title.localeCompare(b.title);
    if (t !== 0) return t;
    return a.id.localeCompare(b.id);
  });

  const total = items.length;
  const page = items.slice(offset, offset + limit).map((e) => ({
    id: e.id,
    type: e.type,
    slug: e.slug,
    title: e.title,
    description: e.description,
    image: e.image ?? null,
    year:
      e.type === "album"
        ? ((e.extraMeta as Record<string, unknown> | undefined)?.year as number | undefined)
        : undefined,
    outbound: e.outbound ?? {},
  }));

  return Response.json({ items: page, total });
}
