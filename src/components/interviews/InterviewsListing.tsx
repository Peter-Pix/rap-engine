"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

export interface InterviewCard {
  id: string;
  slug: string;
  title: string;
  image?: string;
  interviewees: string[];
  channel: string;
  year: string;
  durationMin: number;
  hook?: string;
}

interface InterviewsListingProps {
  interviews: InterviewCard[];
  interviewees: string[]; // unikátní jména pro filtr
  channels: string[]; // unikátní kanály pro filtr
}

function fmtDur(min: number): string {
  if (min >= 60) {
    const h = Math.floor(min / 60);
    const m = min % 60;
    return m ? `${h}h ${m}m` : `${h}h`;
  }
  return `${min}m`;
}

export function InterviewsListing({ interviews, interviewees, channels }: InterviewsListingProps) {
  const [q, setQ] = useState("");
  const [person, setPerson] = useState<string | null>(null);
  const [channel, setChannel] = useState<string | null>(null);
  const [sort, setSort] = useState<"new" | "old">("new");

  const filtered = useMemo(() => {
    let list = interviews;
    if (person) list = list.filter((i) => i.interviewees.includes(person));
    if (channel) list = list.filter((i) => i.channel === channel);
    if (q.trim()) {
      const t = q.trim().toLowerCase();
      list = list.filter(
        (i) =>
          i.title.toLowerCase().includes(t) ||
          i.interviewees.some((n) => n.toLowerCase().includes(t)) ||
          i.channel.toLowerCase().includes(t),
      );
    }
    list = [...list].sort((a, b) => (sort === "new" ? b.year.localeCompare(a.year) : a.year.localeCompare(b.year)));
    return list;
  }, [interviews, person, channel, q, sort]);

  return (
    <div>
      {/* ── Filtry ── */}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Hledat…"
          className="bg-white/[0.04] border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#c8962e]/50 w-full sm:w-56"
        />
        <select
          value={person ?? ""}
          onChange={(e) => setPerson(e.target.value || null)}
          className="bg-white/[0.04] border border-white/10 rounded-lg px-3 py-2 text-sm text-white/80 focus:outline-none"
        >
          <option value="">Interpret (všichni)</option>
          {interviewees.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        <select
          value={channel ?? ""}
          onChange={(e) => setChannel(e.target.value || null)}
          className="bg-white/[0.04] border border-white/10 rounded-lg px-3 py-2 text-sm text-white/80 focus:outline-none"
        >
          <option value="">Kanál (všechny)</option>
          {channels.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <div className="flex rounded-lg border border-white/10 overflow-hidden">
          <button
            onClick={() => setSort("new")}
            className={`px-3 py-2 text-sm ${sort === "new" ? "bg-[#c8962e] text-black" : "text-white/60 hover:text-white"}`}
          >
            Nejnovější
          </button>
          <button
            onClick={() => setSort("old")}
            className={`px-3 py-2 text-sm ${sort === "old" ? "bg-[#c8962e] text-black" : "text-white/60 hover:text-white"}`}
          >
            Nejstarší
          </button>
        </div>
        <span className="text-xs text-white/40 ml-auto">{filtered.length} rozhovorů</span>
      </div>

      {/* ── Karty ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((i) => (
          <Link
            key={i.id}
            href={`/rozhovory/${i.slug}`}
            className="group relative aspect-video overflow-hidden rounded-xl bg-white/[0.03] block"
          >
            {i.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={i.image}
                alt={i.title}
                loading="lazy"
                decoding="async"
                className="absolute inset-0 w-full h-full object-cover"
              />
            ) : (
              <div className="absolute inset-0 w-full h-full flex items-center justify-center bg-white/[0.03]">
                <span className="text-4xl font-black text-white/15">♪</span>
              </div>
            )}
            {/* 80% černý overlay */}
            <div className="absolute inset-0 bg-black/80" />
            <div className="absolute inset-0 p-5 flex flex-col justify-end">
              <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#c8962e] mb-1">
                {i.interviewees.join(" · ")}
              </div>
              <div className="text-base font-bold text-white leading-snug line-clamp-2 group-hover:text-[#c8962e] transition-colors">
                {i.title}
              </div>
              {i.hook && (
                <div className="text-xs text-white/45 mt-1 line-clamp-2 italic">„{i.hook}"</div>
              )}
              <div className="text-xs text-white/50 mt-2 font-mono">
                {i.channel} · {i.year} · {fmtDur(i.durationMin)}
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
