"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { czechPlural, normalizeSearchText, searchTitleRank } from "@/lib/search";

export interface ArtistCard {
  id: string;
  slug: string;
  title: string;
  image?: string;
  realName?: string;
  age?: number;
  city?: string;
  degree: number; // počet vazeb (pro řazení)
}

interface ArtistsListingProps {
  artists: ArtistCard[];
}

type SortKey = "connections" | "name";

export function ArtistsListing({ artists }: ArtistsListingProps) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortKey>("connections");
  const [showAll, setShowAll] = useState(false);

  const filtered = useMemo(() => {
    let list = artists;
    const query = normalizeSearchText(q);
    if (query) {
      list = list.filter((a) =>
        [a.title, a.realName ?? "", a.city ?? ""]
          .some((value) => normalizeSearchText(value).includes(query)),
      );
    }
    list = [...list].sort((a, b) => {
      if (query) {
        const relevance = searchTitleRank(a.title, query) - searchTitleRank(b.title, query);
        if (relevance !== 0) return relevance;
      }
      if (sort === "connections") return b.degree - a.degree;
      return a.title.localeCompare(b.title, "cs");
    });
    return list;
  }, [artists, q, sort]);

  const withPhoto = filtered.filter((a) => Boolean(a.image));
  const withoutPhoto = filtered.filter((a) => !a.image);
  const visibleWithPhoto = showAll ? withPhoto : withPhoto.slice(0, 100);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Hledat interpreta…"
          className="bg-white/[0.04] border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#c8962e]/50 w-full sm:w-56"
        />
        <div className="flex rounded-lg border border-white/10 overflow-hidden">
          {(["connections", "name"] as SortKey[]).map((k) => (
            <button
              key={k}
              onClick={() => setSort(k)}
              className={`px-3 py-2 text-sm ${sort === k ? "bg-[#c8962e] text-black" : "text-white/60 hover:text-white"}`}
            >
              {k === "connections" ? "Nejvíc vazeb" : "Abecedně"}
            </button>
          ))}
        </div>
        <span className="text-xs text-white/40 ml-auto">
          {withPhoto.length} s fotkou · {withoutPhoto.length} bez fotky · celkem {filtered.length}{" "}
          {czechPlural(filtered.length, "interpret", "interpreti", "interpretů")}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {visibleWithPhoto.map((a) => (
          <Link
            key={a.id}
            href={`/raperi/${a.slug}`}
            className="group relative aspect-[3/4] overflow-hidden rounded-xl bg-white/[0.03] block"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={a.image}
              alt={a.title}
              loading="lazy"
              decoding="async"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
            <div className="absolute inset-0 p-4 flex flex-col justify-end">
              <div className="text-lg font-black text-white leading-tight">{a.title}</div>
              {a.realName && <div className="text-[11px] text-white/50 mt-0.5">{a.realName}</div>}
              <div className="text-[11px] font-mono text-white/45 mt-2 leading-snug">
                {a.age ? `${a.age} let` : ""}
                {a.city ? ` · ${a.city}` : ""}
              </div>
            </div>
          </Link>
        ))}
      </div>

      {withoutPhoto.length > 0 && (
        <section className="mt-10" aria-labelledby="bez-fotky">
          <h2 id="bez-fotky" className="text-xs font-mono uppercase tracking-[0.25em] text-white/40 mb-3">
            Bez fotky · {withoutPhoto.length}
          </h2>
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-1.5">
            {withoutPhoto.map((a) => (
              <li key={a.id} className="flex items-baseline gap-2 border-b border-white/[0.04] py-1">
                <Link href={`/raperi/${a.slug}`} className="text-sm text-white/80 hover:text-[#c8962e] transition-colors">
                  {a.title}
                </Link>
                {a.realName && <span className="text-[11px] text-white/35 truncate">{a.realName}</span>}
                {a.city && <span className="text-[11px] text-white/25 ml-auto shrink-0">{a.city}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {filtered.length === 0 && (
        <p className="py-16 text-center text-sm text-white/50">Žádní interpreti neodpovídají hledání.</p>
      )}

      {withPhoto.length > 100 && (
        <div className="mt-8 text-center">
          <button
            onClick={() => setShowAll((v) => !v)}
            className="rounded-lg border border-white/10 hover:border-[#c8962e]/40 px-6 py-2.5 text-sm text-white/70 hover:text-white transition-colors"
          >
            {showAll ? "Zobrazit jen top 100" : `Zobrazit všech ${withPhoto.length} s fotkou`}
          </button>
        </div>
      )}
    </div>
  );
}
