import type { AskResult } from "@/lib/ai/types";
import { readEntities } from "@/lib/content/cache-reader";
import { getPool, listEvidence } from "@/lib/sentinel/db";

/**
 * Fáze 5: AI odpovídá na faktické dotazy jen ze schválených faktů Sentinelu.
 * Šablony jsou deterministické — LLM se na tuto odpověď nepoužije.
 * Když fakt není schválený, odpověď je odmítnutí se stavem, ne odhad.
 */

export interface SentinelMatch {
  entityId: string;
  entityTitle: string;
  predicate: string;
}

interface SlimEntity {
  id: string;
  type: string;
  title: string;
  slug: string;
}

const normalize = (s: string) =>
  s
    .toLocaleLowerCase("cs")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();

const PREDICATES: Array<{ predicate: string; re: RegExp }> = [
  { predicate: "track_count", re: /(kolik|počet)\s+(má\s+)?skladeb|pocet skladeb/ },
  { predicate: "duration_min", re: /(jak|kolik).*(dlouh|minut|trvá|trva)/ },
  { predicate: "published_at", re: /(kdy|když).*(vyšlo|vyslo|vyšel|vysel|vydal|datum)/ },
  { predicate: "produced_by", re: /(kdo|kým|kym).*(produkoval|vyrobil|dělal beat|delal beat|dělá beat)/ },
  { predicate: "has_artist", re: /(kdo|s kým).*(nahrál|nahral|na albu|album)/ },
];

const PREDICATE_LABEL: Record<string, string> = {
  track_count: "počtu skladeb",
  duration_min: "délce",
  published_at: "datu vydání",
  produced_by: "produkci",
  has_artist: "interpretech",
};

export function matchSentinelQuery(
  question: string,
  entities: Record<string, SlimEntity> | null | undefined,
): SentinelMatch | null {
  if (!entities) return null;
  const q = normalize(question);
  if (q.length < 8) return null;

  let best: SlimEntity | null = null;
  for (const entity of Object.values(entities)) {
    if (entity.type !== "artist" && entity.type !== "album" && entity.type !== "track") continue;
    const title = normalize(entity.title);
    if (title.length >= 3 && q.includes(title)) {
      if (!best || title.length > normalize(best.title).length) best = entity;
    }
  }
  if (!best) return null;

  for (const entry of PREDICATES) {
    if (entry.re.test(q)) {
      return { entityId: best.id, entityTitle: best.title, predicate: entry.predicate };
    }
  }
  return null;
}

function templateAnswer(match: SentinelMatch, value: string): string {
  switch (match.predicate) {
    case "track_count":
      return `${match.entityTitle} má ${value} skladeb.`;
    case "duration_min":
      return `${match.entityTitle} trvá ${value} minut.`;
    case "published_at":
      return `${match.entityTitle} vyšlo ${value}.`;
    case "produced_by":
      return `${match.entityTitle} produkoval ${value}.`;
    case "has_artist":
      return `Na ${match.entityTitle} je interpret ${value}.`;
    default:
      return `${match.entityTitle}: ${value}.`;
  }
}

function youtubeUrl(mediaRef: string): string {
  if (mediaRef.startsWith("http")) return mediaRef;
  const [videoId, time] = mediaRef.split("#");
  const seconds = time?.replace("t=", "");
  return seconds
    ? `https://www.youtube.com/watch?v=${videoId}&t=${seconds}s`
    : `https://www.youtube.com/watch?v=${videoId}`;
}

const SENTINEL_META: AskResult["meta"] = {
  latencyMs: 0,
  model: "sentinel-templates",
  attempts: 1,
};

export async function answerFromSentinel(question: string): Promise<AskResult | null> {
  if (!process.env.SENTINEL_DATABASE_URL) return null;
  const entities = readEntities();
  const match = matchSentinelQuery(question, entities as unknown as Record<string, SlimEntity> | null);
  if (!match) return null;

  const pool = getPool();

  const { rows } = await pool.query(
    `SELECT fact_id, value, target_id, status FROM sentinel.fact_version
     WHERE subject=$1 AND predicate=$2 AND status='approved' ORDER BY version DESC, fact_id LIMIT 25`,
    [match.entityId, match.predicate],
  );

  if (rows.length === 0) {
    const any = await pool.query(
      `SELECT status FROM sentinel.fact_version WHERE subject=$1 AND predicate=$2 ORDER BY version DESC LIMIT 1`,
      [match.entityId, match.predicate],
    );
    const status = any.rows[0]?.status;
    return {
      answer: `K ${PREDICATE_LABEL[match.predicate] ?? match.predicate} u „${match.entityTitle}" zatím nemáme doložený a schválený fakt${
        status ? ` (stav: ${status})` : ""
      }. Bez schváleného důkazu nebudu odpovídat odhadem — můžeš nám poslat zdroj přes formulář pro doplnění.`,
      sources: [],
      refused: true,
      verified: true,
      meta: SENTINEL_META,
    };
  }

  const facts = rows;
  const version = facts[0].version;
  const resolveTitle = (targetId: string | null) =>
    targetId ? entities?.[targetId]?.title ?? targetId : null;

  // Interpreti alb: uveď všechny schválené, ne jen prvního.
  if (match.predicate === "has_artist") {
    const artists = facts
      .map((f) => resolveTitle(f.target_id))
      .filter((title): title is string => Boolean(title));
    const evidence = await listEvidence(pool, facts[0].fact_id, version);
    const sources = evidence.map((e) => ({
      id: e.content_hash.slice(0, 12),
      title: `${e.domain} · ${e.value_excerpt.slice(0, 60)}`,
      type: "evidence",
      url: e.media_ref && !e.media_ref.startsWith("http") ? youtubeUrl(e.media_ref) : e.url,
    }));
    return {
      answer: `Na ${match.entityTitle} ${artists.length === 1 ? "je interpret" : "jsou interpreti"} ${artists.join(", ")}.`,
      sources,
      refused: false,
      verified: true,
      meta: SENTINEL_META,
    };
  }

  const fact = facts[0];
  const value = fact.target_id ? entities?.[fact.target_id]?.title ?? fact.target_id : fact.value;
  const evidence = await listEvidence(pool, fact.fact_id, version);
  const sources = evidence.map((e) => ({
    id: e.content_hash.slice(0, 12),
    title: `${e.domain} · ${e.value_excerpt.slice(0, 60)}`,
    type: "evidence",
    url: e.media_ref && !e.media_ref.startsWith("http") ? youtubeUrl(e.media_ref) : e.url,
  }));

  return {
    answer: templateAnswer(match, String(value)),
    sources,
    refused: false,
    verified: true,
    meta: SENTINEL_META,
  };
}
