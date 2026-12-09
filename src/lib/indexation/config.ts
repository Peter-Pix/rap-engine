/**
 * Indexation Engine — Configuration
 *
 * Default scoring weights and thresholds.
 * Override via `createConfig(overrides)` for environment-specific tuning.
 */

import type { IndexationConfig } from "./types";

/** Default signal weights (sum = 100). */
export const DEFAULT_WEIGHTS: IndexationConfig["weights"] = {
  description: 15,   // meta description length
  image: 10,         // primary image exists
  faq: 5,            // FAQ / structured Q&A present
  schema: 10,        // Schema.org markup generated
  relations: 25,     // outbound edges to other entities
  backlinks: 15,     // inbound references from other entities
  content: 10,        // MDX body length
  profile: 10,        // editorial profile completeness
};

/** Default indexation thresholds. */
export const DEFAULT_THRESHOLDS: IndexationConfig["thresholds"] = {
  candidate: 20,       // ≥ this  → CANDIDATE
  indexable: 40,       // ≥ this  → INDEXABLE
  authoritative: 70,   // ≥ this  → AUTHORITATIVE (sitemap inclusion, fallback)
};

/** Per-type authoritative thresholds (sitemap inclusion).
 * Lower = more permissive (more entities in sitemap).
 * Higher = stricter (only top quality).
 * Uses DEFAULT_THRESHOLDS.authoritative as fallback for unknown types.
 *
 * 30. 11. 2026: taxonomie (žánry/styly/labely/města/...) měla thresholdy 65–80,
 * ale reálně dosahuje max ~60 — takže 0 entit se dostalo do sitemapy. Sníženo
 * na dosažitelné hodnoty (top čtvrtina až polovina každého typu), ať se long-tail
 * stránky objeví v sitemapě. Kvalitu pořád hlídá indexable práh (40).
 */
export const TYPE_THRESHOLDS: Record<string, number> = {
  artist: 60,      // Core content — image + description + relations = OK
  album: 60,       // Core content — cover + tracks = OK
  track: 60,       // Core content
  label: 42,       // Context — sitemap: top ~čtvrtina labelů
  collective: 45,  // Context
  scene: 30,       // Context — 5 entit, skoro žádné signály
  genre: 55,       // Taxonomy — sitemap: top ~polovina žánrů
  style: 35,       // Taxonomy — tenké, top čtvrtina
  theme: 80,       // Taxonomy (zaniklé typy — bez entit)
  mood: 80,        // Taxonomy (zaniklé typy — bez entit)
  location: 45,    // Location — po obohacení dosahuje ~35–50
  producer: 45,    // Producer
  article: 35,     // Content — editořský obsah patří do sitemapy (score ~33–39)
  event: 60,       // Content — should be well-written
  interview: 40,   // Content — rozhovor s transkriptem (content signál je max, sitemap pro všechny s přepisem)
  claim: 80,       // Fragment — tvrzení se zdrojem, NEní samostatná SEO stránka (jen do grafu)
};

/** Default full configuration. */
export const DEFAULT_CONFIG: IndexationConfig = {
  weights: DEFAULT_WEIGHTS,
  thresholds: DEFAULT_THRESHOLDS,
};

/**
 * Resolve authoritative threshold for a given entity type.
 * Core content (artist/album/track) = lower bar (60)
 * Taxonomy (genre/style/theme/mood) = higher bar (80)
 */
export function getAuthoritativeThreshold(type: string): number {
  return TYPE_THRESHOLDS[type] ?? DEFAULT_THRESHOLDS.authoritative;
}

/**
 * Create a config with optional overrides.
 * Missing keys fall back to defaults.
 */
export function createConfig(
  overrides?: Partial<IndexationConfig>,
): IndexationConfig {
  return {
    weights: { ...DEFAULT_WEIGHTS, ...overrides?.weights },
    thresholds: { ...DEFAULT_THRESHOLDS, ...overrides?.thresholds },
  };
}

/**
 * Validate that weights sum to 100 and thresholds are ordered.
 * Throws on invalid config.
 */
export function validateConfig(config: IndexationConfig): void {
  const { weights, thresholds } = config;

  const weightSum = Object.values(weights).reduce((a, b) => a + b, 0);
  if (Math.abs(weightSum - 100) > 0.001) {
    throw new Error(
      `IndexationConfig: weights must sum to 100, got ${weightSum}`,
    );
  }

  if (
    !(
      thresholds.candidate < thresholds.indexable &&
      thresholds.indexable < thresholds.authoritative
    )
  ) {
    throw new Error(
      `IndexationConfig: thresholds must be ordered candidate < indexable < authoritative`,
    );
  }
}
