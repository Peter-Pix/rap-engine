import type { Metadata } from "next";
import Link from "next/link";
import { readEntities } from "@/lib/content/cache-reader";

export const metadata: Metadata = {
  title: "Časová osa alb — 4rap.cz",
  description:
    "Česká a slovenská rapová alba chronologicky — co vyšlo kdy, od roku 2001 po dnešek.",
};

interface YearAlbum {
  id: string;
  slug: string;
  title: string;
  artist?: string;
}

export default function CasovaOsaPage() {
  const entities = readEntities();
  const groups = new Map<number, YearAlbum[]>();

  if (entities) {
    for (const e of Object.values(entities)) {
      if (e.type !== "album") continue;
      const year = (e.extraMeta as { year?: unknown } | undefined)?.year;
      if (typeof year !== "number" || year < 1900 || year > 2100) continue;
      const artistIds = e.outbound?.RELATED_ARTIST ?? [];
      const artists = artistIds
        .map((artistId) => entities[artistId]?.title)
        .filter((title): title is string => Boolean(title));
      const list = groups.get(year) ?? [];
      list.push({ id: e.id, slug: e.slug, title: e.title, artist: artists.join(" · ") || undefined });
      groups.set(year, list);
    }
  }

  const years = [...groups.entries()]
    .map(([year, albums]) => ({
      year,
      albums: albums.sort((a, b) => a.title.localeCompare(b.title, "cs")),
    }))
    .sort((a, b) => b.year - a.year);

  const total = years.reduce((s, g) => s + g.albums.length, 0);
  const firstYear = years.length ? years[years.length - 1].year : null;
  const lastYear = years.length ? years[0].year : null;

  return (
    <main className="mx-auto max-w-3xl px-6 sm:px-8 pt-28 sm:pt-36 pb-24">
      <header className="mb-12">
        <p className="mb-3 text-[11px] font-mono uppercase tracking-[0.3em] text-[#c8962e]">
          Diskografie
        </p>
        <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-white leading-tight">
          Časová osa alb
        </h1>
        <p className="mt-4 max-w-2xl text-base text-white/50">
          {total} alb v databázi od {firstYear ?? "—"} po {lastYear ?? "—"}. Klikni
          na album a ocitni se v síti.
        </p>
      </header>

      {/* Ročníkové kotvy (PR6) */}
      <nav aria-label="Roky" className="mb-8 flex flex-wrap gap-1.5">
        {years.map((g) => (
          <a
            key={`nav-${g.year}`}
            href={`#rok-${g.year}`}
            className="rounded-full border border-white/10 px-2.5 py-1 text-[11px] font-mono text-white/50 transition-colors hover:border-[#c8962e]/50 hover:text-white"
          >
            {g.year}
          </a>
        ))}
      </nav>

      <div className="space-y-12">
        {years.map((g) => (
          <section
            key={g.year}
            id={`rok-${g.year}`}
            className="relative scroll-mt-24 border-l border-white/10 pl-6"
          >
            <span className="absolute -left-[5px] top-2 h-2.5 w-2.5 rounded-full bg-[#c8962e]" />
            <h2 className="text-2xl font-black tracking-tight text-white">
              {g.year}
              <span className="ml-2 align-middle text-xs font-mono text-white/35">
                {g.albums.length}
              </span>
            </h2>
            <ul className="mt-3 space-y-1.5">
              {g.albums.map((a) => (
                <li key={a.id}>
                  <Link
                    href={`/alba/${a.slug}`}
                    className="group inline-flex items-baseline gap-2.5"
                  >
                    <span className="text-sm text-white/75 transition-colors group-hover:text-white">
                      {a.title}
                    </span>
                    {a.artist && (
                      <span className="text-xs font-mono text-white/30">{a.artist}</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}
