"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

export interface ArtistCard {
  id: string;
  slug: string;
  title: string;
  image?: string;
  realName?: string;
  age?: number;
  city?: string;
  lastRelease?: string; // "Název alba/singlu · rok"
  degree: number; // počet vazeb (pro řazení)
}

interface ArtistsListingProps {
  artists: ArtistCard[];
}

type SortKey = "connections" | "name" | "newest";

export function ArtistsListing({ artists }: ArtistsListingProps) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortKey>("connections");

  const filtered = useMemo(() => {
    let list = artists;
    if (q.trim()) {
      const t = q.trim().toLowerCase();
      list = list.filter(
        (a) =>
          a.title.toLowerCase().includes(t) ||
          (a.realName ?? "").toLowerCase().includes(t) ||
          (a.city ?? "").toLowerCase().includes(t),
      );
    }
    list = [...list].sort((a, b) => {
      if (sort === "connections") return b.degree - a.degree;
      if (sort === "name") return a.title.localeCompare(b.title, "cs");
      // newest — podle roku v lastRelease
      const ya = (a.lastRelease ?? "").match(/(\d{4})$/)?.[1] ?? "0";
      const yb = (b.lastRelease ?? "").match(/(\d{4})$/)?.[1] ?? "0";
      return yb.localeCompare(ya);
    });
    return list;
  }, [artists, q, sort]);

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
          {(["connections", "name", "newest"] as SortKey[]).map((k) => (
            <button
              key={k}
              onClick={() => setSort(k)}
              className={`px-3 py-2 text-sm ${sort === k ? "bg-[#c8962e] text-black" : "text-white/60 hover:text-white"}`}
            >
              {k === "connections" ? "Nejvíc vazeb" : k === "name" ? "Abecedně" : "Nejnovější"}
            </button>
          ))}
        </div>
        <span className="text-xs text-white/40 ml-auto">{filtered.length} interpretů</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {filtered.map((a) => (
          <Link
            key={a.id}
            href={`/raperi/${a.slug}`}
            className="group relative aspect-[3/4] overflow-hidden rounded-xl bg-white/[0.03] block"
          >
            {a.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={a.image}
                alt={a.title}
                loading="lazy"
                decoding="async"
                className="absolute inset-0 w-full h-full object-cover"
              />
            ) : (
              <div className="absolute inset-0 w-full h-full flex items-center justify-center bg-white/[0.03]">
                <span className="text-5xl font-black text-white/15">♪</span>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
            <div className="absolute inset-0 p-4 flex flex-col justify-end">
              <div className="text-lg font-black text-white leading-tight">{a.title}</div>
              {a.realName && <div className="text-[11px] text-white/50 mt-0.5">{a.realName}</div>}
              <div className="text-[11px] font-mono text-white/45 mt-2 leading-snug">
                {a.age ? `${a.age} let` : ""}
                {a.city ? ` · ${a.city}` : ""}
              </div>
              {a.lastRelease && (
                <div className="text-[11px] font-mono text-[#c8962e] mt-1 truncate">{a.lastRelease}</div>
              )}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
