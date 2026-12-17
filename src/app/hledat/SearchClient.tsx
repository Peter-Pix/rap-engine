"use client";

import { useState, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Input } from "@/components/ui/Input";
import Fuse from "fuse.js";
import { czechPlural, normalizeSearchText, searchTitleRank } from "@/lib/search";

interface SearchEntry {
  id: string;
  type: string;
  slug: string;
  title: string;
  description: string;
  context: string;
}

type IndexedSearchEntry = SearchEntry & {
  searchTitle: string;
  searchDescription: string;
  searchContext: string;
};

interface SearchClientProps {
  entries: SearchEntry[];
}

const TYPE_LABELS: Record<string, string> = {
  artist: "Umělec",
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
};

const TYPE_ROUTE: Record<string, string> = {
  artist: "raperi",
  album: "alba",
  track: "skladby",
  genre: "zanry",
  style: "styly",
  theme: "temata",
  mood: "nalady",
  scene: "sceny",
  label: "labely",
  location: "lokality",
  article: "clanky",
  collective: "kolektivy",
  producer: "producenti",
  event: "akce",
};

export default function SearchClient({ entries }: SearchClientProps) {
  // Inicializace z URL (`?q=…`) — SearchBar i přímé odkazy předávají dotaz
  // přes query param. Bez tohoto by `/hledat?q=baron` zobrazilo prázdný stav.
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get("q") ?? "";
  const [query, setQuery] = useState(urlQuery);
  const [activeType, setActiveType] = useState<string | null>(null);
  // Sledujeme poslední URL query, aby šlo při klientské navigaci
  // (SearchBar → „Zobrazit všechny výsledky“ na téže stránce) derivovat
  // nový stav během renderu místo setState v effectu.
  const [syncedQuery, setSyncedQuery] = useState(urlQuery);

  if (urlQuery !== syncedQuery) {
    setSyncedQuery(urlQuery);
    setQuery(urlQuery);
    setActiveType(null);
  }

  const indexedEntries = useMemo<IndexedSearchEntry[]>(() => entries.map((entry) => ({
    ...entry,
    searchTitle: normalizeSearchText(entry.title),
    searchDescription: normalizeSearchText(entry.description),
    searchContext: normalizeSearchText(entry.context),
  })), [entries]);

  const fuse = useMemo(() => {
    if (indexedEntries.length === 0) return null;
    return new Fuse(indexedEntries, {
      keys: [
        { name: "searchTitle", weight: 0.5 },
        { name: "searchDescription", weight: 0.3 },
        { name: "searchContext", weight: 0.15 },
        { name: "type", weight: 0.05 },
      ],
      threshold: 0.35,
      includeScore: true,
      includeMatches: true,
      minMatchCharLength: 2,
    });
  }, [indexedEntries]);

  // Všechny shody před omezením a kategorií. Z této množiny se počítají i
  // facetové počty — jinak po kliknutí na Album zmizí ostatní kategorie.
  const allResults = useMemo(() => {
    const normalizedQuery = normalizeSearchText(query);
    if (!fuse || normalizedQuery.length < 2) return [];
    return fuse.search(normalizedQuery)
      .map((r) => ({ ...r.item, score: r.score ?? 1 }))
      .sort((a, b) => {
        const relevance = searchTitleRank(a.title, normalizedQuery) - searchTitleRank(b.title, normalizedQuery);
        if (relevance !== 0) return relevance;
        if (a.score !== b.score) return a.score - b.score;
        return a.title.localeCompare(b.title, "cs") || a.id.localeCompare(b.id);
      });
  }, [fuse, query]);

  const filteredResults = useMemo(
    () => activeType ? allResults.filter((item) => item.type === activeType) : allResults,
    [allResults, activeType],
  );
  const results = useMemo(() => filteredResults.slice(0, 50), [filteredResults]);

  const typeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    allResults.forEach((r) => {
      counts[r.type] = (counts[r.type] || 0) + 1;
    });
    return counts;
  }, [allResults]);

  const allTypes = useMemo(() => {
    const set = new Set<string>();
    entries.forEach((e) => set.add(e.type));
    return Array.from(set).sort();
  }, [entries]);

  return (
    <div className="space-y-6">
      {/* Search input */}
      <div className="relative">
        <Input
          type="text"
          placeholder="Hledat umělce, alba, žánry, lokality..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full pl-10"
          autoFocus
        />
        <svg
          className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-500"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
          />
        </svg>
        {query && (
          <button
            onClick={() => setQuery("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
          >
            ✕
          </button>
        )}
      </div>

      {/* Type filters */}
      {query.trim().length >= 2 && results.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setActiveType(null)}
            className={`text-xs px-3 py-1.5 rounded-full transition-all ${
              activeType === null
                ? "bg-[var(--re-accent)] text-zinc-900 font-bold"
                : "bg-zinc-800 text-zinc-400 hover:bg-zinc-700"
            }`}
          >
            Vše ({allResults.length})
          </button>
          {allTypes.map((t) => {
            const count = typeCounts[t] || 0;
            if (count === 0) return null;
            return (
              <button
                key={t}
                onClick={() => setActiveType(activeType === t ? null : t)}
                className={`text-xs px-3 py-1.5 rounded-full transition-all ${
                  activeType === t
                    ? "bg-[var(--re-accent)] text-zinc-900 font-bold"
                    : "bg-zinc-800 text-zinc-400 hover:bg-zinc-700"
                }`}
              >
                {TYPE_LABELS[t] || t} ({count})
              </button>
            );
          })}
        </div>
      )}

      {/* Results */}
      {query.trim().length >= 2 && (
        <div className="space-y-4">
          {filteredResults.length > results.length && (
            <p className="text-xs text-zinc-500" role="status">
              Zobrazeno {results.length} z {filteredResults.length} {czechPlural(filteredResults.length, "výsledku", "výsledků", "výsledků")}
            </p>
          )}
          {results.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {results.map((entry) => (
                <ResultCard key={entry.id} entry={entry} />
              ))}
            </div>
          ) : (
            <div className="text-center py-20">
              <p className="text-zinc-500 text-lg mb-2">Žádné výsledky</p>
              <p className="text-zinc-600 text-sm">Zkus jiný dotaz</p>
            </div>
          )}
        </div>
      )}

      {query.trim().length === 1 && (
        <p className="py-10 text-center text-sm text-zinc-500">Napiš aspoň 2 znaky.</p>
      )}

      {/* Empty state */}
      {query.trim().length === 0 && (
        <div className="text-center py-20">
          <p className="text-zinc-500 text-lg mb-2">Začni psát pro vyhledávání</p>
          <p className="text-zinc-600 text-sm">Hledej umělce, alba, žánry, lokality, scény...</p>
        </div>
      )}
    </div>
  );
}

function ResultCard({ entry }: { entry: SearchEntry }) {
  const routePrefix = TYPE_ROUTE[entry.type] || entry.type + "s";
  const typeLabel = TYPE_LABELS[entry.type] || entry.type;

  return (
    <Link href={`/${routePrefix}/${entry.slug}`} className="block group">
      <div className="glass glass-hover rounded-xl p-5 transition-all duration-200 group-hover:translate-y-[-1px] h-full flex flex-col">
        <div className="flex items-center gap-2 mb-2">
          <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--re-accent)] bg-[var(--re-accent)]/10 px-1.5 py-0.5 rounded-sm">
            {typeLabel}
          </span>
        </div>
        <h3 className="font-bold text-zinc-100 group-hover:text-white transition-colors mb-2 leading-snug">
          {entry.title}
        </h3>
        <p className="text-sm text-zinc-500 line-clamp-2 flex-1">
          {entry.description}
        </p>
        {entry.context && (
          <p className="text-xs text-zinc-600 mt-2 line-clamp-1 italic">
            {entry.context}
          </p>
        )}
      </div>
    </Link>
  );
}
