/** All supported entity types as a const tuple */
export const ENTITY_TYPES = [
  "artist",
  "album",
  "track",
  "genre",
  "style",
  "theme",
  "mood",
  "scene",
  "label",
  "location",
  "article",
  "collective",
  "producer",
  "event",
  "interview",
  "claim",
] as const;

/** Union of all supported entity types */
export type EntityType = (typeof ENTITY_TYPES)[number];

// ─── URL Route Mapping ────────────────────────────────────────────────────

/**
 * Maps each entity type to its Czech URL prefix.
 * Used by the cache builder to generate `routes.json` and by the routing
 * layer to resolve `[type]/[slug]` → entity ID.
 *
 * ⚠️ CLIENT-SAFE FILE — must not import Node.js built-ins. Server-only
 * constants live in `constants.server.ts`.
 */
export const TYPE_ROUTE_MAP: Record<EntityType, string> = {
  artist: "/raperi",
  album: "/alba",
  track: "/skladby",
  genre: "/zanry",
  style: "/styly",
  theme: "/temata",
  mood: "/nalady",
  scene: "/sceny",
  label: "/labely",
  location: "/lokality",
  article: "/clanky",
  collective: "/kolektivy",
  producer: "/producenti",
  event: "/akce",
  interview: "/rozhovory",
  claim: "/tvrzeni",
} as const;
