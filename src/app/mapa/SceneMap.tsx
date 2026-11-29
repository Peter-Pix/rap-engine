"use client";

import { useEffect, useMemo, useState } from "react";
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

  // Escape zavře modál.
  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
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

  const maxCount = Math.max(1, ...cities.map((c) => c.artistCount));
  const activeCity = points.find((p) => p.id === activeId) ?? null;

  // Labely ukazujeme pro největší města (top 12 podle počtu interpretů) —
  // jinak se v Praze/severu Čech názvy slévají. Menší města se ukážou při hoveru.
  const labeledIds = useMemo(
    () =>
      new Set(
        [...cities]
          .sort((a, b) => b.artistCount - a.artistCount)
          .slice(0, 12)
          .map((c) => c.id),
      ),
    [cities],
  );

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
            className="text-[11px] font-mono uppercase tracking-wider border border-white/10 rounded px-2 py-1 text-white/65 hover:text-white/80 hover:border-white/25 transition-colors"
          >
            {showLabels ? "Skrýt názvy" : "Zobrazit názvy"}
          </button>
          <button
            type="button"
            onClick={() => setZoomed((v) => !v)}
            className="text-[11px] font-mono uppercase tracking-wider border border-white/10 rounded px-2 py-1 text-white/65 hover:text-white/80 hover:border-white/25 transition-colors"
          >
            {zoomed ? "Zmenšit" : "Zvětšit"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-6 items-start lg:items-stretch">
      <div className="relative w-full overflow-x-auto scene-map-scroll lg:sticky lg:top-4">
        <svg
          viewBox={`0 0 ${MAP_VIEWBOX.width} ${MAP_VIEWBOX.height}`}
          preserveAspectRatio="xMidYMid meet"
          className={
            zoomed
              ? "block h-auto w-full min-w-[1400px]"
              : "block h-auto w-full min-w-[640px] sm:min-w-[760px]"
          }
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
            const isActive = activeId === p.id;
            const href = `/lokality/${p.slug}`;
            const countLabel = p.artistCount === 1 ? "interpret" : "interpretů";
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
                  setSelected(p);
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
                {showLabels && (labeledIds.has(p.id) || isActive) && (
                  <text
                    x={p.x + p.r + 5}
                    y={p.y + (p.id === "location_trnava" ? 26 : 5)}
                    fontSize={22}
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

        {/* Scroll hint — jen na obrazovkách, kde se mapa nevejde */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center pb-2 sm:hidden">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-white/75 bg-black/75 backdrop-blur rounded-full px-3 py-1">
            ← posuň mapu →
          </span>
        </div>

        {/* Tooltip */}
        {activeCity && (
          <div className="pointer-events-none absolute left-3 top-3 glass rounded-lg px-3 py-2 text-sm">
            <div className="font-semibold text-white">{activeCity.title}</div>
            <div className="text-white/50 text-xs font-mono">
              {activeCity.artistCount}{" "}
              {activeCity.artistCount === 1 ? "interpret" : "interpretů"}
            </div>
          </div>
        )}
      </div>

      {/* Pravý panel: legenda + seznam měst (využívá prázdný prostor) */}
      <div className="w-full">
        {/* Legenda */}
        <div className="glass rounded-xl p-4">
          <p className="text-[11px] font-mono uppercase tracking-[0.25em] text-white/55 mb-3">
            Jak číst mapu
          </p>
          <ul className="space-y-2 text-xs text-white/75">
            <li className="flex items-center gap-2">
              <span className="inline-block w-3 h-3 rounded-full bg-[#c8962e] shrink-0" />
              Velikost bodu = počet interpretů z daného města
            </li>
            <li className="flex items-center gap-2">
              <span className="inline-block w-2 h-2 rounded-full bg-[#c8962e]/70 shrink-0" />
              Nejvíce: {maxCount}× · nejméně: 1×
            </li>
            <li className="flex items-center gap-2">
              <span className="text-[#c8962e] shrink-0">↗</span>
              Klikni na bod → detail města (modál, zůstaneš na mapě)
            </li>
          </ul>
        </div>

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
                  className="inline-flex items-center gap-1.5 text-xs px-2 py-1 rounded border border-white/[0.1] text-white/85 hover:text-[#c8962e] hover:border-[#c8962e]/40 transition-colors"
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
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Detail města ${selected.title}`}
        >
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setSelected(null)}
          />
          <div className="relative w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#0c0c0c] p-6 sm:p-7 shadow-2xl">
            <button
              type="button"
              onClick={() => setSelected(null)}
              aria-label="Zavřít"
              className="absolute right-4 top-4 w-8 h-8 rounded-full border border-white/10 text-white/60 hover:text-white hover:border-white/30 transition-colors"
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
              {selected.artistCount === 1 ? "interpret" : "interpretů"} z města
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
                      className="rounded-full border border-white/[0.12] px-3 py-1 text-xs text-white/85 hover:border-[#c8962e]/50 hover:text-[#c8962e] transition-colors"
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
              Prokliknout na město →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
