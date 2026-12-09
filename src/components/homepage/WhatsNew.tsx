import Link from "next/link";

/**
 * "Co je tu novýho" — lidská sekce na homepage.
 * Ne technika (žádné "máme X entit"), ale co to znamená pro fanouška rapu.
 * Ručně kurátorováno — po každé větší dávce práce se přepíše.
 */

const CHANGELOG = [
  {
    date: "prosinec 2026",
    tag: "Rozhovory",
    title: "Přes 50 rozhovorů s celým přepisem",
    body: "Yzomandias, Ektor, Řezník, Bobby Blaze, Rytmus a další mluví o tom, jak to doopravdy mají. Celý přepis, ne útržky — projdi si, co kdo řekl.",
    href: "/rozhovory",
  },
  {
    date: "prosinec 2026",
    tag: "Hlídáme scénu",
    title: "Nový desky a singly ti neutečou",
    body: "Automaticky hlídáme, co vychází. Když někdo pustí nový singl nebo album, přidáme ho, ať se na 4rap dostaneš dřív než všude jinde.",
  },
  {
    date: "průběžně",
    tag: "Mapa",
    title: "Celá scéna je propojená",
    body: "Kdo komu dělá beaty, kdo s kým nahrál, kdo odkud přišel. Proklikej se scénou po vláknech — od Yzomandiase k někomu, o kom jsi nevěděl.",
    href: "/sceny",
  },
] as const;

const WORKING_ON = [
  "Z rozhovorů vytahujeme, co kdo řekl — kdo se kde narodil, kdo komu dělá manažera, s kým nahrával. Věci, co jinde nenajdeš.",
] as const;

const PLANNED = [
  "Rozšíříme mapu o další města a propojení.",
  "Postupně složíme celej příběh scény z rozhovorů, které přibývají.",
] as const;

export default function WhatsNew() {
  return (
    <section className="mb-12 sm:mb-16" aria-label="Co je tu novýho">
      <div className="mb-5 flex items-baseline gap-3">
        <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
          Co je tu novýho
        </h2>
        <span className="h-px flex-1 bg-white/[0.08]" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {CHANGELOG.map((item) => (
          <div
            key={item.title}
            className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 flex flex-col gap-2"
          >
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#c8962e]">
                {item.tag}
              </span>
              <span className="text-[10px] font-mono text-white/30">{item.date}</span>
            </div>
            <h3 className="text-base font-bold text-white leading-snug">{item.title}</h3>
            <p className="text-sm text-white/55 leading-relaxed">{item.body}</p>
            {"href" in item && item.href ? (
              <Link
                href={item.href}
                className="mt-auto inline-flex items-center gap-1 text-sm text-[#c8962e] hover:text-[#e0a63c] transition-colors"
              >
                Prozkoumat <span aria-hidden>→</span>
              </Link>
            ) : null}
          </div>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5">
          <p className="mb-2 text-[10px] font-mono uppercase tracking-[0.2em] text-white/35">
            Na čem teď děláme
          </p>
          {WORKING_ON.map((t) => (
            <p key={t} className="text-sm text-white/60 leading-relaxed">
              {t}
            </p>
          ))}
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5">
          <p className="mb-2 text-[10px] font-mono uppercase tracking-[0.2em] text-white/35">
            Co chystáme
          </p>
          <ul className="space-y-1.5">
            {PLANNED.map((t) => (
              <li key={t} className="text-sm text-white/60 leading-relaxed flex gap-2">
                <span className="text-[#c8962e]">·</span>
                {t}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
