"use client";

import { useMemo, useState, useCallback, useRef, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";

// ─── Types ─────────────────────────────────────────────────────────────────

export interface CestaArtistItem {
  id: string;
  slug: string;
  title: string;
  image?: string | null;
}

interface PathStep {
  id: string;
  type: string;
  slug: string;
  title: string;
  relationLabel: string;
  relation: string;
}

interface PathResult {
  found: boolean;
  distance: number;
  steps: PathStep[];
  explored: number;
}

// ─── Denní výzva (deterministická dvojice podle data) ──────────────────────
function dailySeed(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}
function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}
function dailyPair(artists: CestaArtistItem[]): { from: CestaArtistItem; to: CestaArtistItem } | null {
  if (artists.length < 2) return null;
  const h = hashStr(dailySeed(new Date()));
  const i = h % artists.length;
  let j = Math.floor(h / 31) % artists.length;
  if (j === i) j = (i + 1) % artists.length;
  return { from: artists[i], to: artists[j] };
}

// ─── Pomocné pro vizuální cestu ──────────────────────────────────────────
const TYPE_ROUTE: Record<string, string> = {
  artist: "raperi", producer: "producenti", album: "alba", track: "skladby",
  label: "labely", genre: "zanry", style: "styly", theme: "temata", mood: "nalady",
  location: "lokality", collective: "kolektivy", scene: "sceny",
};
const TYPE_LABEL: Record<string, string> = {
  artist: "rapper", producer: "producent", album: "album", track: "skladba",
  label: "label", genre: "žánr", style: "styl", theme: "téma", mood: "nálada",
  location: "lokalita", collective: "kolektiv", scene: "scéna",
};

function distanceVerdict(distance: number): string {
  switch (distance) {
    case 1: return "Přímá vazba — jsou na jednom tracku, labelu nebo scéně.";
    case 2: return "Kamarád kamaráda — dělí je jediný zprostředkovatel.";
    case 3: return "Tři kroky — propojí je dva lidé nebo projekty.";
    default: return `${distance} kroků — dlouhá cesta přes půlku scény.`;
  }
}

// ─── Picker (autocomplete pro jednoho rappera) ──────────────────────────────

function ArtistPicker({
  label,
  artists,
  value,
  onChange,
}: {
  label: string;
  artists: CestaArtistItem[];
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  const selected = value ? artists.find((a) => a.id === value) : null;

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 1) return artists.slice(0, 8);
    const norm = (s: string) =>
      s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return artists.filter((a) => norm(a.title).includes(norm(q))).slice(0, 8);
  }, [query, artists]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  if (selected) {
    return (
      <div className="relative pl-4 py-1">
        <span
          aria-hidden
          className="absolute left-0 top-1 bottom-1 w-[2px] rounded-full"
          style={{ background: "linear-gradient(180deg, #c8962ecc, #c8962e22)" }}
        />
        <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-zinc-600 mb-2">
          {label}
        </div>
        <div className="flex items-center gap-3">
          {selected.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={selected.image}
              alt={selected.title}
              loading="lazy"
              decoding="async"
              className="w-12 h-12 rounded-full object-cover shrink-0"
              style={{ boxShadow: "0 0 0 2px #c8962e" }}
            />
          ) : (
            <div className="w-12 h-12 rounded-full shrink-0 flex items-center justify-center text-lg font-black bg-[#c8962e22] text-[#c8962e]">
              {selected.title.charAt(0)}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="font-bold text-white truncate">{selected.title}</div>
            <Link href={`/raperi/${selected.slug}`} className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors">
              Zobrazit profil →
            </Link>
          </div>
          <button
            onClick={() => {
              onChange(null);
              setQuery("");
            }}
            aria-label="Změnit"
            className="text-xs text-zinc-500 hover:text-zinc-200 px-2 py-1 rounded-md transition-colors shrink-0"
          >
            Změnit
          </button>
        </div>
      </div>
    );
  }

  return (
    <div ref={wrapRef} className="relative">
      <div className="text-[11px] font-mono uppercase tracking-widest text-zinc-600 mb-2">
        {label}
      </div>
      <input
        type="text"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder="Hledej rappera…"
        className="w-full bg-transparent border-b border-white/10 focus:border-[#c8962e] outline-none text-white text-lg py-2 placeholder:text-zinc-600 transition-colors"
      />
      {open && (
        <div className="absolute z-20 mt-2 w-full bg-[#121212] border border-white/10 rounded-lg shadow-xl max-h-72 overflow-y-auto">
          {results.length === 0 ? (
            <div className="px-4 py-3 text-sm text-zinc-500">Nic nenalezeno</div>
          ) : (
            results.map((a) => (
              <button
                key={a.id}
                onClick={() => {
                  onChange(a.id);
                  setQuery("");
                  setOpen(false);
                }}
                className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-white/5 text-left transition-colors"
              >
                {a.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.image} alt="" className="w-7 h-7 rounded-full object-cover" />
                ) : (
                  <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold bg-[#c8962e22] text-[#c8962e]">
                    {a.title.charAt(0)}
                  </div>
                )}
                <span className="text-sm text-white/80 truncate">{a.title}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

// ─── Hlavní komponenta ─────────────────────────────────────────────────────

export default function CestaClient({ artists }: { artists: CestaArtistItem[] }) {
  const params = useSearchParams();
  const fromParam = params.get("from");
  const toParam = params.get("to");
  const [from, setFrom] = useState<string | null>(fromParam);
  const [to, setTo] = useState<string | null>(toParam);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PathResult | null>(null);
  const [computedPair, setComputedPair] = useState<{ from: string; to: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const reqRef = useRef(0);

  const daily = useMemo(() => dailyPair(artists), [artists]);

  const canSearch = from && to && from !== to;

  const invalidateResult = useCallback(() => {
    reqRef.current++;
    setLoading(false);
    setResult(null);
    setComputedPair(null);
    setError(null);
    setCopied(false);
  }, []);

  const changeFrom = useCallback((id: string | null) => {
    invalidateResult();
    setFrom(id);
  }, [invalidateResult]);

  const changeTo = useCallback((id: string | null) => {
    invalidateResult();
    setTo(id);
  }, [invalidateResult]);

  const search = useCallback(
    async (fromId?: string, toId?: string) => {
      const f = fromId ?? from;
      const t = toId ?? to;
      if (!f || !t) return;
      const reqId = ++reqRef.current;
      setLoading(true);
      setError(null);
      setResult(null);
      setComputedPair(null);
      setCopied(false);
      try {
        const res = await fetch(`/api/cesta?from=${encodeURIComponent(f)}&to=${encodeURIComponent(t)}`);
        const data = await res.json();
        if (reqId !== reqRef.current) return; // pozdní doběh staršího požadavku
        if (!res.ok) {
          setError(data.error || "Něco se pokazilo");
        } else {
          setResult(data);
          setComputedPair({ from: f, to: t });
          const url = `/cesta?from=${encodeURIComponent(f)}&to=${encodeURIComponent(t)}`;
          // Synchronní shallow update — async router.replace se pod zátěží
          // mohl opozdit a nechat starou dvojici v URL i po novém výsledku.
          window.history.replaceState(null, "", url);
        }
      } catch {
        if (reqId === reqRef.current) setError("Síťová chyba");
      } finally {
        if (reqId === reqRef.current) setLoading(false);
      }
    },
    [from, to],
  );

  // Otevření sdíleného odkazu: oba parametry → rovnou spočítej cestu.
  useEffect(() => {
    if (!fromParam || !toParam) return;
    const timer = window.setTimeout(() => search(fromParam, toParam), 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="min-h-screen pt-28 sm:pt-36 pb-24 px-6 sm:px-12 max-w-4xl mx-auto">
      <header className="mb-12">
        <p className="text-[11px] font-mono uppercase tracking-[0.3em] text-[#c8962e] mb-3">
          Rap graph
        </p>
        <h1 className="text-3xl sm:text-5xl font-bold text-white tracking-tight leading-tight">
          Cesta mezi rappery
        </h1>
        <p className="text-white/50 mt-4 text-base sm:text-lg leading-relaxed max-w-2xl">
          Vyber dva rappery a zjisti, jak jsou propojení — přes featy, producenty,
          labely, skupiny i scény. Nejkratší <em>smysluplná</em> cesta v grafu 34&nbsp;794 vazeb.
        </p>
      </header>

      {daily && (
        <div className="mb-10 rounded-xl border border-[#c8962e]/25 bg-[#c8962e]/[0.05] p-5">
          <p className="text-[11px] font-mono uppercase tracking-[0.25em] text-[#c8962e] mb-2">
            Denní výzva
          </p>
          <p className="text-sm text-white/70 leading-relaxed">
            Najdi cestu mezi <strong className="text-white">{daily.from.title}</strong> a{" "}
            <strong className="text-white">{daily.to.title}</strong>.
          </p>
          <button
            onClick={() => {
              setFrom(daily.from.id);
              setTo(daily.to.id);
              search(daily.from.id, daily.to.id);
            }}
            className="mt-3 inline-flex items-center gap-2 rounded-full bg-[#c8962e] px-4 py-2 text-sm font-semibold text-black transition-colors hover:bg-[#d8a53a]"
          >
            Přijmout výzvu →
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 mb-8">
        <ArtistPicker label="Od" artists={artists} value={from} onChange={changeFrom} />
        <ArtistPicker label="K" artists={artists} value={to} onChange={changeTo} />
      </div>

      <div className="mb-12">
        <button
          onClick={() => search()}
          disabled={!canSearch || loading}
          className="px-6 py-3 rounded-full bg-[#c8962e] text-black font-semibold text-sm disabled:opacity-30 disabled:cursor-not-allowed hover:bg-[#d8a53a] transition-colors"
        >
          {loading ? "Hledám…" : "Najdi cestu"}
        </button>
        {from && to && from === to && (
          <p className="text-xs text-zinc-500 mt-2">Vyber dva různé rappery.</p>
        )}
      </div>

      {error && (
        <p className="text-red-400 text-sm mb-8">{error}</p>
      )}

      {result && result.found && computedPair && computedPair.from === from && computedPair.to === to && (() => {
        const fromArt = artists.find((a) => a.id === from);
        const toArt = artists.find((a) => a.id === to);
        // Prostřední uzly = "most" (spojují oba rappery)
        const middle = result.steps.slice(1, -1);
        return (
          <section className="border-t border-white/10 pt-8">
            {/* Hlavička s verdictem */}
            <div className="mb-8">
              <p className="text-[11px] font-mono uppercase tracking-[0.25em] text-[#c8962e] mb-3">
                {result.distance} {result.distance === 1 ? "krok" : result.distance < 5 ? "kroky" : "kroků"} od sebe
              </p>
              <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight leading-tight">
                <Link href={`/raperi/${fromArt?.slug}`} className="text-[#c8962e] hover:underline">{fromArt?.title}</Link>
                <span className="text-white/25 mx-2">↔</span>
                <Link href={`/raperi/${toArt?.slug}`} className="text-[#c8962e] hover:underline">{toArt?.title}</Link>
              </h2>
              <p className="mt-2 text-sm sm:text-base text-white/50 max-w-xl">
                {distanceVerdict(result.distance)}
              </p>
            </div>

            {/* Vizuální cesta — uzly + vazby */}
            <ol className="relative">
              {result.steps.map((step, i) => {
                const isPerson = step.type === "artist" || step.type === "producer";
                const isEndpoint = i === 0 || i === result.steps.length - 1;
                const href = `/${TYPE_ROUTE[step.type] ?? step.type}/${step.slug}`;
                return (
                  <li key={i}>
                    {i > 0 && (
                      <div className="flex flex-col items-start py-1 ml-7">
                        <div className="h-4 w-px bg-[#c8962e]/25" />
                        <span className="text-[11px] font-mono uppercase tracking-wider text-[#c8962e]/80 bg-[#c8962e]/10 px-2 py-0.5 rounded-full">
                          {step.relationLabel}
                        </span>
                        <div className="h-4 w-px bg-[#c8962e]/25" />
                      </div>
                    )}
                    <Link
                      href={href}
                      className={`group flex items-center gap-3 px-3 py-2.5 -mx-3 rounded-xl transition-colors ${isEndpoint ? "hover:bg-[#c8962e]/5" : "hover:bg-white/5"}`}
                    >
                      <span
                        className={`rounded-full flex items-center justify-center font-black shrink-0 ${
                          isEndpoint
                            ? "w-14 h-14 text-lg bg-[#c8962e] text-black ring-2 ring-[#c8962e]/40"
                            : isPerson
                              ? "w-11 h-11 text-sm bg-white/15 text-white"
                              : "w-9 h-9 text-xs bg-white/[0.07] text-white/60"
                        }`}
                      >
                        {step.title.charAt(0)}
                      </span>
                      <span className="min-w-0">
                        <span className={`block truncate ${isEndpoint ? "text-white font-bold text-base" : isPerson ? "text-white font-semibold text-sm" : "text-white/70 text-sm"}`}>
                          {step.title}
                        </span>
                        <span className="block text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                          {TYPE_LABEL[step.type] ?? step.type}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>

            {/* Most — kdo/co je spojuje */}
            {middle.length > 0 && (
              <div className="mt-6 rounded-xl border border-white/10 bg-white/[0.02] p-4">
                <p className="text-xs font-mono uppercase tracking-wider text-zinc-500 mb-1.5">
                  Co je spojuje
                </p>
                <p className="text-sm text-white/75 leading-relaxed">
                  {fromArt?.title} a {toArt?.title} propojuje{" "}
                  {middle.map((s, j) => (
                    <span key={s.id}>
                      <Link href={`/${TYPE_ROUTE[s.type] ?? s.type}/${s.slug}`} className="text-[#c8962e] font-semibold hover:underline">{s.title}</Link>
                      {j < middle.length - 1 ? " a " : ""}
                    </span>
                  ))}
                  .
                </p>
              </div>
            )}

            <div className="mt-6">
              <button
                onClick={() => {
                  if (!from || !to) return;
                  const url = `${window.location.origin}/cesta?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
                  navigator.clipboard?.writeText(url).catch(() => {});
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1500);
                }}
                className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-xs font-medium text-white/80 transition-colors hover:border-[#c8962e]/50 hover:text-white"
              >
                {copied ? "Zkopírováno ✓" : "Sdílet cestu"}
              </button>
            </div>
          </section>
        );
      })()}

      {result && !result.found && computedPair && computedPair.from === from && computedPair.to === to && (
        <section className="border-t border-white/10 pt-8">
          <h2 className="text-[11px] font-mono uppercase tracking-[0.25em] text-white/40 mb-3">
            Žádná cesta
          </h2>
          <p className="text-white/60 text-sm leading-relaxed max-w-xl">
            Mezi těmito rappery jsme nenašli propojení (prohledáno {result.explored} uzlů).
            Zkus jinou dvojici — nebo je to dvojice, která se zatím v grafu nepotkala.
          </p>
        </section>
      )}
    </main>
  );
}
