// ═══════════════════════════════════════════════════════════════
// RAPENGINE — Search helpers
//
// Shared types and helpers for the MiniSearch-powered full‑text
// search UI (header dropdown + /hledat page).
// ═══════════════════════════════════════════════════════════════

import type { EntityType } from "@/lib/content/constants";

/** Jednotná podoba dotazu napříč headerem, listingy a /hledat. */
export function normalizeSearchText(value: string): string {
  return value
    .toLocaleLowerCase("cs")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Přesný název → začátek názvu → začátek slova → výskyt → fuzzy. */
export function searchTitleRank(title: string, normalizedQuery: string): number {
  const normalizedTitle = normalizeSearchText(title);
  if (normalizedTitle === normalizedQuery) return 0;
  if (normalizedTitle.startsWith(normalizedQuery)) return 1;
  if (normalizedTitle.split(/\s+/).some((word) => word.startsWith(normalizedQuery))) return 2;
  if (normalizedTitle.includes(normalizedQuery)) return 3;
  return 4;
}

/** České tvary pro 0/1/2–4/5+, včetně 21/22/25 apod. */
export function czechPlural(count: number, one: string, few: string, many: string): string {
  const n = Math.abs(count);
  if (n === 1) return one;
  if (n >= 2 && n <= 4) return few;
  return many;
}

/** Search types map 1:1 to EntityType but keep their own namespace. */
export type SearchEntityType = EntityType;

export interface SearchDocument {
  id: string;
  type: EntityType;
  title: string;
  slug: string;
  url: string;
  description: string;
  /** Rich searchable secondary text — realName, origin, label, etc. */
  context?: string;
}

export const ENTITY_TYPE_LABELS: Record<EntityType, string> = {
  artist: "Rapper",
  album: "Album",
  track: "Skladba",
  genre: "Žánr",
  style: "Styl",
  theme: "Téma",
  mood: "Nálada",
  scene: "Scéna",
  label: "Label",
  location: "Lokalita",
  article: "Článek",
  collective: "Kolektiv",
  producer: "Producent",
  event: "Akce",
  interview: "Rozhovor",
  claim: "Tvrzení",
};

export const ENTITY_TYPE_COLORS: Record<EntityType, string> = {
  artist: "#c8962e",  // zlatá — sjednoceno s --re-accent
  album: "#60a5fa",
  track: "#f472b6",
  genre: "#34d399",
  style: "#a78bfa",
  theme: "#fb923c",
  mood: "#c084fc",
  scene: "#f87171",
  label: "#a78bfa",
  location: "#38bdf8",
  article: "#fb923c",
  collective: "#fbbf24",
  producer: "#4ade80",
  event: "#f472b6",
  interview: "#60a5fa",
  claim: "#34d399",
};
