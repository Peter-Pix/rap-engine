"use client";

import Link from "next/link";
import { TYPE_ROUTE_MAP } from "@/lib/content/constants";
import { KeyTrackPlayer } from "@/components/content/key-track-player";
import type { FeaturedTrackTile } from "@/lib/content/featured-tracks";

interface FeaturedTracksProps {
  tracks: FeaturedTrackTile[];
}

/**
 * „Dnes hrajem" — horizontální pás 10 přehratelných skladeb (30s Deezer preview).
 */
export function FeaturedTracks({ tracks }: FeaturedTracksProps) {
  if (!tracks.length) return null;

  return (
    <section className="mb-16">
      <div className="flex items-baseline justify-between mb-5">
        <h2 className="text-[11px] font-mono uppercase tracking-[0.25em] text-white/35">
          Dnes hrajem
        </h2>
        <Link
          href="/skladby"
          className="text-[11px] font-mono uppercase tracking-[0.15em] text-white/40 hover:text-[#c8962e] transition-colors"
        >
          Všechny →
        </Link>
      </div>

      <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.15)_transparent]">
        {tracks.map((track, i) => {
          const route = `${TYPE_ROUTE_MAP.track}/${track.slug}`;
          return (
            <div
              key={track.id}
              className="relative w-[168px] sm:w-[180px] shrink-0 group"
            >
              <Link
                href={route}
                className="block relative aspect-square overflow-hidden bg-white/[0.04]"
              >
                {track.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={track.image}
                    alt={track.title}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-white/[0.03]">
                    <div className="text-4xl font-black text-white/15">♪</div>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
              </Link>

              <div className="absolute bottom-14 left-2 flex items-center gap-2">
                <KeyTrackPlayer title={track.title} deezerId={track.deezerId} id={track.id} />
              </div>

              <div className="mt-2 pr-6">
                <div className="text-[13px] font-semibold text-white leading-tight truncate">
                  <span className="text-white/35 font-mono text-[10px] mr-1">{i + 1}.</span>
                  {track.title}
                </div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-white/45 truncate">
                  {track.artistTitle ?? "—"}
                  {track.year ? ` · ${track.year}` : ""}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
