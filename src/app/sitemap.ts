/**
 * Sitemap — Indexation Engine Integration
 *
 * Replaces the legacy flat sitemap with a pipeline-driven approach:
 *
 *   Cache → SEO Analyzer → Indexation Engine → Sitemap Generator
 *
 * Only AUTHORITATIVE entities (seoScore ≥ 70 by default) are included.
 * Graph-aware lastModified ensures freshness when linked content changes.
 *
 * Backward compatibility: the public URL `/sitemap.xml` is unchanged.
 * Future multi-sitemap splitting is supported via the slice API.
 *
 * Performance: prefers pre-computed `indexation-state.json` (build time).
 * Falls back to live computation if the cache slice is missing.
 */

import type { MetadataRoute } from "next";
import { readEntities, readInbound } from "@/lib/content/cache-reader";
import { readIndexationCache } from "@/lib/content/cache-indexation";
import {
  runIndexationEngine,
  generateSitemapEntries,
} from "@/lib/indexation";
import type { ScoredEntity } from "@/lib/indexation";


export default function sitemap(): MetadataRoute.Sitemap {
  const entities = readEntities();
  const inbound = readInbound();

  if (!entities || !inbound || !Object.keys(entities).length || !Object.keys(inbound).length) {
    throw new Error("Cannot publish sitemap without the catalog");
  }

  // Prefer pre-computed indexation state (fast path)
  const cached = readIndexationCache();
  let scored: ScoredEntity[];

  if (cached?.entities?.length) {
    // Re-hydrate lightweight scored entities from the build cache
    scored = cached.entities.map((c) => {
      const entity = entities[c.id];
      return {
        entity,
        signals: c.signals,
        seoScore: c.seoScore,
        state: c.state as import("@/lib/indexation").IndexationState,
        graphUpdatedAt: c.graphUpdatedAt,
      };
    }).filter((s): s is ScoredEntity => s.entity != null);
  } else {
    // Fallback: compute at request time (slower, but safe)
    const result = runIndexationEngine(entities, inbound);
    scored = result.scored;
  }

  // Generate sitemap entries from AUTHORITATIVE entities
  const entries = generateSitemapEntries(scored);
  if (!entries.some(({ url }) => new URL(url).pathname.split("/").length > 2)) {
    throw new Error("Cannot publish a sitemap without entity pages");
  }
  return entries;
}
