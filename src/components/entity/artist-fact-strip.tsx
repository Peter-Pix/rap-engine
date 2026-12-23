import Link from "next/link";
import type { ArtistFact, ArtistHook } from "@/lib/content/artist-facts";

/**
 * Hero pás faktů pro profil interpreta.
 *
 * Záměrně **bez ikon a bez prózy**: malý label + konkrétní hodnota. Všechno
 * jsou data, která v katalogu už byla (datum narození, věk, odkud, od kdy,
 * label, vlastní jméno) — jen se dřív zobrazovala jako jedna šedá řádka
 * v `white/50`, kde je nikdo nečetl.
 */

interface Props {
  facts: ArtistFact[];
  hook: ArtistHook | null;
}

export function ArtistFactStrip({ facts, hook }: Props) {
  if (facts.length === 0 && !hook) return null;

  return (
    <div className="px-8 sm:px-12 pt-6 pb-2">
      {facts.length > 0 && (
        <dl className="flex flex-wrap gap-x-8 gap-y-4 sm:gap-x-10">
          {facts.map((fact) => (
            <div key={fact.key} className="min-w-0">
              <dt className="text-[10px] font-mono uppercase tracking-[0.22em] text-[#c8962e]/70">
                {fact.label}
              </dt>
              <dd className="mt-1 text-[15px] sm:text-base font-medium text-white/85 leading-tight break-words">
                {fact.value}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {hook && (
        <figure className="mt-6 max-w-3xl border-l-2 border-[#c8962e]/50 pl-4">
          <blockquote className="text-lg sm:text-xl font-semibold text-white/90 leading-snug">
            {hook.kind === "quote" ? `„${hook.text}“` : hook.text}
          </blockquote>
          <figcaption className="mt-2 text-xs text-white/40 font-mono tracking-wide">
            {hook.href ? (
              <Link href={hook.href} className="underline decoration-white/20 underline-offset-4 hover:text-white/70">
                {hook.attribution}
              </Link>
            ) : (
              hook.attribution
            )}
          </figcaption>
        </figure>
      )}
    </div>
  );
}
