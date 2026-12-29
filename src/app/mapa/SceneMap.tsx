"use client";

import { useEffect, useRef, useMemo, useState } from "react";
import Link from "next/link";
import {
  COUNTRY_PATHS,
  MAP_VIEWBOX,
  projectToMap,
} from "@/lib/content/map-geometry";

export interface MapCity {
  id: string;
  slug: string;
  title: string;
  description?: string;
  artistCount: number;
  lon: number;
  lat: number;
  artists?: { title: string; slug: string }[];
}

function artistLabel(n: number) {
  return n === 1 ? "interpret" : n >= 2 && n <= 4 ? "interpreti" : "interpretů";
}

interface SceneMapProps {
  cities: MapCity[];
}

/** Poloměr bodu podle počtu interpretů (sqrt škála, ať Praha nezničí zbytek). */
function radiusFor(count: number): number {
  if (count <= 0) return 5;
  return Math.min(38, 6 + Math.sqrt(count) * 3.6);
}

/**
 * Interaktivní SVG mapa CZ/SK rapové scény.
 *
 * - Obrysy zemí z Natural Earth (viz map-geometry.ts).
 * - Body = města, odkud interpreti pocházejí; velikost dle počtu interpretů.
 * - Každý bod je odkaz na profil města: klik myší (client-side navigace),
 *   Enter/Space z klávesnice, tap na dotyku. Ctrl/⌘/Shift/Alt+klik nechá
 *   prohlížeči otevřít nový panel (běžné chování odkazu).
 * - Bez závislostí, bez externích dlaždic — celé je to ~5 KB SVG.
 */
export default function SceneMap({ cities }: SceneMapProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [showLabels, setShowLabels] = useState(true);
  const [zoomed, setZoomed] = useState(false);
  const [selected, setSelected] = useState<MapCity | null>(null);

  const viewport = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [width, setWidth] = useState(320);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(viewport.current!);
    return () => observer.disconnect();
  }, []);

  function openCity(city: MapCity) {
    history.pushState({ mapDetail: true }, "", "#mesto-" + city.slug);
    setSelected(city);
  }

  function closeCity() {
    if (history.state?.mapDetail) history.back();
    else {
      history.replaceState({}, "", location.pathname + location.search);
      setSelected(null);
    }
  }

  useEffect(() => {
    const sync = () => setSelected(cities.find(c => location.hash === "#mesto-" + c.slug) ?? null);
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [cities]);

  useEffect(() => {
    if (!selected) return;
    const modal = dialog.current!;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    modal.showModal();
    return () => {
      modal.close();
      document.body.style.overflow = previous;
    };
  }, [selected]);

  // Projekce měst + seřazení (velké body první, malé navrch → malá města
  // nezmizí pod velkými).
  const points = useMemo(() => {
    return cities
      .map((c) => {
        const { x, y } = projectToMap(c.lon, c.lat);
        return { ...c, x, y, r: radiusFor(c.artistCount) };
      })
      .sort((a, b) => b.r - a.r);
  }, [cities]);

  const activeCity = points.find((p) => p.id === activeId) ?? null;

  const mapWidth = zoomed ? Math.max(width * 1.8, 830) : width;
  const scale = MAP_VIEWBOX.width / Math.max(1, mapWidth);
  const font = 13 * scale;
  // Try four positions in priority order, skipping occupied rectangles.
  const labels = useMemo(() => {
    const taken = points.map(p => ({ x: p.x - p.r, y: p.y - p.r, w: 2*p.r, h: 2*p.r }));
    const result = new Map<string, {x:number; y:number}>();
    for (const p of points.slice(0, zoomed ? 24 : 12)) {
      const w = (p.title.length * .66 + .5) * font;
      const h = 1.5 * font;
      const d = p.r + .25 * font;
      for (const [x,y] of [[p.x+d,p.y-h/2],[p.x-d-w,p.y-h/2],[p.x-w/2,p.y-d-h],[p.x-w/2,p.y+d]]) {
        if (x < 0 || y < 0 || x+w > MAP_VIEWBOX.width || y+h > MAP_VIEWBOX.height) continue;
        if (taken.some(b => x < b.x+b.w && x+w > b.x && y < b.y+b.h && y+h > b.y)) continue;
        taken.push({x,y,w,h});
        result.set(p.id,{ x:x+.2*font, y:y+font });
        break;
      }
    }
    return result;
  }, [points, font, zoomed]);

  return (
    <div className="glass rounded-2xl p-4 sm:p-6">
      <div className="flex items-center justify-between mb-3 gap-3 flex-wrap">
        <p className="text-[11px] font-mono uppercase tracking-[0.25em] text-white/55">
          {cities.length} měst · {cities.reduce((s, c) => s + c.artistCount, 0)} vazeb
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className="min-h-11 text-xs font-mono uppercase tracking-wider border border-white/10 rounded px-2 py-1 text-white/65 hover:text-white/80 hover:border-white/25 transition-colors"
          >
            {showLabels ? "Skrýt názvy" : "Zobrazit názvy"}
          </button>
          <button
            type="button"
            onClick={() => {
              const box = viewport.current!;
              const center = (box.scrollLeft + box.clientWidth / 2) / box.scrollWidth;
              setZoomed(!zoomed);
              requestAnimationFrame(() => {
                box.scrollLeft = center * box.scrollWidth - box.clientWidth / 2;
              });
            }}
            className="min-h-11 text-xs font-mono uppercase tracking-wider border border-white/10 rounded px-2 py-1 text-white/65 hover:text-white/80 hover:border-white/25 transition-colors"
          >
            {zoomed ? "Zmenšit" : "Zvětšit"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-6 items-start lg:items-stretch">
      <div ref={viewport} className="relative min-w-0 w-full overflow-x-auto scene-map-scroll lg:sticky lg:top-4">
        <svg
          viewBox={`0 0 ${MAP_VIEWBOX.width} ${MAP_VIEWBOX.height}`}
          preserveAspectRatio="xMidYMid meet"
          className="block h-auto max-w-none"
          style={{ width: zoomed ? mapWidth : "100%" }}
          role="group"
          aria-label="Mapa české a slovenské rapové scény. Jednotlivá města jsou odkazy na profil města."
        >
          <defs>
            <radialGradient id="cityGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#c8962e" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#c8962e" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Obrysy zemí */}
          {Object.entries(COUNTRY_PATHS).map(([iso, d]) => (
            <path
              key={iso}
              d={d}
              fill="rgba(255,255,255,0.03)"
              stroke="rgba(200,150,46,0.35)"
              strokeWidth={2}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          ))}

          {/* Body měst — každý je odkaz na /lokality/<slug> */}
          {points.map((p) => {
            const label = labels.get(p.id);
            const isActive = activeId === p.id;
            const href = `/lokality/${p.slug}`;
            const countLabel = artistLabel(p.artistCount);
            return (
              <a
                key={p.id}
                href={href}
                className="scene-map-link"
                aria-label={`${p.title} — ${p.artistCount} ${countLabel}`}
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") setActiveId(p.id);
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === "mouse") setActiveId(null);
                }}
                onFocus={() => setActiveId(p.id)}
                onBlur={() => setActiveId(null)}
                onClick={(e) => {
                  // Modifikátory / prostřední tlačítko → nech browseru
                  // (nové okno, nový panel). Jinak modál s detailem města.
                  if (
                    e.metaKey ||
                    e.ctrlKey ||
                    e.shiftKey ||
                    e.altKey ||
                    e.button !== 0
                  ) {
                    return;
                  }
                  e.preventDefault();
                  openCity(p);
                }}
              >
                {p.artistCount > 0 && (
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={p.r * 1.8}
                    fill="url(#cityGlow)"
                    pointerEvents="none"
                  />
                )}
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={p.r}
                  fill={isActive ? "#e8b455" : "#c8962e"}
                  fillOpacity={isActive ? 1 : 0.85}
                  stroke="rgba(0,0,0,0.5)"
                  strokeWidth={1.5}
                  className="transition-all duration-200"
                  vectorEffect="non-scaling-stroke"
                />
                {/* Neviditelný větší terč pro snadné najetí i klik */}
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={Math.max(p.r, 14)}
                  fill="transparent"
                />
                {/* Focus ring — zobrazí se jen při ovládání klávesnicí */}
                <circle
                  className="scene-map-focus"
                  cx={p.x}
                  cy={p.y}
                  r={Math.max(p.r + 6, 15)}
                  fill="none"
                  stroke="#e8b455"
                  strokeWidth={2}
                  pointerEvents="none"
                />
                {showLabels && label && (
                  <text
                    x={label.x}
                    y={label.y}
                    fontSize={font}
                    fontWeight={600}
                    fontFamily="ui-monospace, monospace"
                    fill={isActive ? "#fff" : "rgba(255,255,255,0.75)"}
                    stroke="rgba(0,0,0,0.85)"
                    strokeWidth={4}
                    paintOrder="stroke"
                    pointerEvents="none"
                  >
                    {p.title}
                  </text>
                )}
              </a>
            );
          })}
        </svg>

        {/* Tooltip */}
        {activeCity && (
          <div className="pointer-events-none absolute left-3 top-3 glass rounded-lg px-3 py-2 text-sm">
            <div className="font-semibold text-white">{activeCity.title}</div>
            <div className="text-white/50 text-xs font-mono">
              {activeCity.artistCount}{" "}
              {artistLabel(activeCity.artistCount)}
            </div>
          </div>
        )}
      </div>

      {/* Pravý panel: legenda + seznam měst (využívá prázdný prostor) */}
      <div className="w-full">
        <p className="text-sm text-white/75">Větší bod znamená víc interpretů. Vyber město na mapě nebo v seznamu.{zoomed && " Mapu posuneš do stran."}</p>
        {/* Všechna města */}
        <div className="mt-4">
          <p className="text-[11px] font-mono uppercase tracking-[0.25em] text-white/55 mb-3">
            Všechna města ({cities.length})
          </p>
          <div className="flex flex-wrap gap-1.5 lg:max-h-[300px] lg:overflow-y-auto lg:pr-1">
            {[...cities]
              .sort((a, b) => b.artistCount - a.artistCount)
              .map((c) => (
                <Link
                  key={c.id}
                  href={`/lokality/${c.slug}`}
                  onClick={e => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    openCity(c);
                  }}
                  className="inline-flex min-h-11 items-center gap-1.5 text-xs px-2 py-1 rounded border border-white/[0.1] text-white/85 hover:text-[#c8962e] hover:border-[#c8962e]/40 transition-colors"
                >
                  {c.title}
                  <span className="text-white/55 font-mono">{c.artistCount}</span>
                </Link>
              ))}
          </div>
        </div>
      </div>
      </div>

      {/* Modál města — detail bez opuštění mapy */}
      {selected && (
        <dialog
          ref={dialog}
          onCancel={e => { e.preventDefault(); closeCity(); }}
          onClick={e => { if (e.target === e.currentTarget) closeCity(); }}
          aria-label={`Detail města ${selected.title}`}
          className="fixed inset-0 mx-auto mt-auto mb-0 sm:my-auto w-full max-w-md max-h-[85dvh] overflow-y-auto bg-transparent p-0 backdrop:bg-black/70"
        >
          <div className="relative w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#0c0c0c] p-6 sm:p-7 shadow-2xl">
            <button
              type="button"
              onClick={closeCity}
              aria-label="Zavřít"
              className="absolute right-4 top-4 w-11 h-11 rounded-full border border-white/10 text-white/60 hover:text-white hover:border-white/30 transition-colors"
            >
              ✕
            </button>

            <p className="mb-1 text-[11px] font-mono uppercase tracking-[0.3em] text-[#c8962e]">
              Město
            </p>
            <h2 className="mb-1 text-2xl sm:text-3xl font-black tracking-tight text-white">
              {selected.title}
            </h2>
            <p className="mb-3 text-xs font-mono text-white/50">
              {selected.artistCount}{" "}
              {artistLabel(selected.artistCount)} z města
            </p>

            {selected.description && (
              <p className="mb-4 text-sm leading-relaxed text-white/65">
                {selected.description}
              </p>
            )}

            {selected.artists && selected.artists.length > 0 && (
              <div className="mb-5">
                <p className="mb-2 text-[11px] font-mono uppercase tracking-[0.25em] text-white/45">
                  Interpreti
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {selected.artists.map((a) => (
                    <Link
                      key={a.slug}
                      href={`/raperi/${a.slug}`}
                      className="inline-flex items-center min-h-11 rounded-full border border-white/[0.12] px-3 py-1 text-xs text-white/85 hover:border-[#c8962e]/50 hover:text-[#c8962e] transition-colors"
                    >
                      {a.title}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <Link
              href={`/lokality/${selected.slug}`}
              className="inline-flex items-center gap-2 rounded-full bg-[#c8962e] px-5 py-2.5 text-sm font-bold text-black transition-colors hover:bg-[#e0a63c]"
            >
              Prozkoumat město →
            </Link>
          </div>
        </dialog>
      )}
    </div>
  );
}
