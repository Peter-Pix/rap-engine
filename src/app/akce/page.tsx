import type { Metadata } from "next";
import { readAllUpcomingEvents } from "@/lib/content/events";

export const metadata: Metadata = {
  title: "Akce — koncerty a festivaly CZ/SK rapu",
  description:
    "Nadcházející koncerty, festivaly a akce české a slovenské rapové scény.",
};

export const revalidate = 3600;

export default function AkcePage() {
  const events = readAllUpcomingEvents();

  return (
    <main className="mx-auto max-w-4xl px-6 sm:px-8 pt-28 sm:pt-36 pb-24">
      <header className="mb-12">
        <p className="mb-3 text-[11px] font-mono uppercase tracking-[0.3em] text-[#c8962e]">
          Live
        </p>
        <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-white leading-tight">
          Akce
        </h1>
        <p className="mt-4 max-w-2xl text-base text-white/50">
          Nadcházející koncerty a festivaly české a slovenské rapové scény.
        </p>
      </header>

      {events.length === 0 ? (
        <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-6">
          <p className="text-white/50">
            Kalendář je zatím prázdný — zdroj aktuálně nevrací žádné nadcházející
            akce. Obnovujeme každé pondělí; jakmile se koncert objeví, doplníme ho.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {events.map((e) => {
            const date = new Date(e.event_date);
            return (
              <a
                key={e.id}
                href={e.ticket_url || e.source_url || "#"}
                target={e.ticket_url || e.source_url ? "_blank" : undefined}
                rel="noopener noreferrer"
                className="group flex gap-4 items-start rounded-xl border border-white/[0.07] bg-white/[0.02] p-4 hover:border-[#c8962e]/40 transition-colors"
              >
                <div className="flex flex-col items-center justify-center w-14 shrink-0 py-2 rounded-lg bg-white/[0.04]">
                  <span className="text-xl font-bold text-white leading-none">{date.getDate()}</span>
                  <span className="text-[11px] font-mono uppercase text-white/50">
                    {date.toLocaleString("cs", { month: "short" })}
                  </span>
                  <span className="text-[10px] font-mono text-white/35">{date.getFullYear()}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-base font-semibold text-white group-hover:text-[#c8962e] transition-colors">
                    {e.title}
                  </h2>
                  <p className="text-sm text-white/50">
                    {e.venue}
                    {e.city ? ` · ${e.city}` : ""}
                    {e.country ? ` · ${e.country}` : ""}
                  </p>
                  <p className="text-xs text-white/35 mt-1">
                    {e.event_type}
                    {e.headliners?.length ? ` · ${e.headliners.join(", ")}` : ""}
                  </p>
                </div>
                <span className="text-xs font-mono text-white/40 group-hover:text-[#c8962e] transition-colors">
                  →
                </span>
              </a>
            );
          })}
        </div>
      )}

      <p className="mt-10 text-[11px] font-mono text-white/30">
        Zdroj: {events[0]?.source ?? "—"} · aktualizováno automaticky
      </p>
    </main>
  );
}
