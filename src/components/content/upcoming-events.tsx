/**
 * UpcomingEventsForArtist — server component.
 *
 * Čte lokální `content/events.json` přes `@/lib/content/events`.
 * Žádný vendor call, žádný API klíč. 44rap závislost byla odstraněna —
 * jeho API je mrtvé (`account_api_key_blocked`), takže sekce dřív tiše
 * vracela prázdno.
 */

import {
  readUpcomingEventsForArtist,
  type EventType,
} from "@/lib/content/events";

const EVENT_TYPE_COLOR: Record<EventType, string> = {
  concert: "bg-[#c8962e]",
  festival: "bg-purple-500",
  party: "bg-emerald-500",
  battle: "bg-red-500",
  meet_greet: "bg-sky-500",
  other: "bg-white/30",
};

export function UpcomingEventsForArtist({ artistName }: { artistName: string }) {
  const events = readUpcomingEventsForArtist(artistName);

  // Bez dat sekci vůbec nevykreslujeme — prázdná sekce "Žádné naplánované
  // koncerty" na každém profilu působí jako nedodělek, ne jako informace.
  if (events.length === 0) return null;

  return (
    <section className="mb-10 pb-10 border-b border-white/[0.06]">
      <h2 className="text-sm font-mono font-bold uppercase tracking-widest text-white mb-6">
        🎤 Nadcházející koncerty
      </h2>
      <div className="space-y-2">
        {events.map((e) => {
          const date = new Date(e.event_date);
          const day = date.getDate();
          const month = date.toLocaleString("cs", { month: "short" });
          const isHeadliner = (e.headliners || []).some(
            (h) => h.toLowerCase().trim() === artistName.toLowerCase().trim(),
          );

          return (
            <a
              key={e.id}
              href={e.ticket_url || e.source_url || "#"}
              target={e.ticket_url || e.source_url ? "_blank" : undefined}
              rel="noopener noreferrer"
              className="group grid grid-cols-[50px_1fr_auto] gap-3 items-center py-2.5 px-2 -mx-2 rounded transition-colors hover:bg-white/[0.04]"
            >
              <div className="flex flex-col items-center justify-center w-12 py-1 bg-white/[0.04] group-hover:bg-[#c8962e]/10 transition-colors">
                <span className="text-base font-bold text-white leading-none">{day}</span>
                <span className="text-[11px] font-mono uppercase text-white/50 tracking-wider">{month}</span>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className={`w-1.5 h-1.5 rounded-full ${EVENT_TYPE_COLOR[e.event_type] ?? "bg-white/30"}`} />
                  <span className="text-[11px] font-mono uppercase tracking-wider text-white/40">
                    {e.event_type}
                  </span>
                  {isHeadliner && (
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#c8962e] font-bold">
                      Headliner
                    </span>
                  )}
                </div>
                <h3 className="text-sm font-semibold text-white truncate">{e.title}</h3>
                <p className="text-xs text-white/50 truncate">
                  {e.venue}, {e.city}
                </p>
              </div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-white/40 group-hover:text-[#c8962e] transition-colors">
                {e.ticket_url || e.source_url ? "Vstupenky →" : ""}
              </div>
            </a>
          );
        })}
      </div>
      <p className="mt-4 text-[11px] font-mono text-white/30">zdroj: {events[0].source}</p>
    </section>
  );
}
