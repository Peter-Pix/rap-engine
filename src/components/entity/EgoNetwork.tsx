import Link from "next/link";

/**
 * EgoNetwork — malá „síť kolem entity" na profilu.
 *
 * Server-rendered SVG (bez klientského JS) — lehké, rychlé, klikatelné a
 * přístupné (každý soused je odkaz). Cíl: proměnit textový profil v doors
 * do grafu podle dat (interaktivní formáty drží pozornost 3–20× víc).
 */

export interface EgoNode {
  id: string;
  type: string;
  title: string;
  route: string;
}

interface EgoNetworkProps {
  centerTitle: string;
  neighbors: EgoNode[];
  /** Celkový počet přímých vazeb před oříznutím na 8. */
  totalNeighbors?: number;
}

const W = 760;
const H = 340;
const CX = W / 2;
const CY = H / 2;
const RADIUS = 118;

const TYPE_FILL: Record<string, string> = {
  artist: "#c8962e",
  collective: "#c8962e",
  producer: "#c8962e",
  album: "#4ecdc4",
  track: "#95e1d3",
  label: "#ff6b6b",
  location: "#f38181",
  genre: "#a8e6cf",
  style: "#a8e6cf",
  scene: "#a8e6cf",
  article: "#cfcfcf",
};

function truncate(s: string, n: number): string {
  if (s.length <= n) return s;
  return s.slice(0, n - 1).trimEnd() + "…";
}

export function EgoNetwork({ centerTitle, neighbors, totalNeighbors }: EgoNetworkProps) {
  const n = neighbors.length;
  const points = neighbors.map((nb, i) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return {
      ...nb,
      x: CX + Math.cos(angle) * RADIUS,
      y: CY + Math.sin(angle) * RADIUS,
    };
  });

  return (
    <section data-jump-section data-jump-label="Síť" className="px-8 sm:px-12 pb-10">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h2 className="text-[11px] font-mono uppercase tracking-[0.25em] text-white/40">
            Kde je {truncate(centerTitle, 24)} v síti
          </h2>
          <p className="mt-1 text-sm text-white/55">
            {totalNeighbors && totalNeighbors > n
              ? `Ukázka ${n} z ${totalNeighbors} přímých vazeb`
              : `${n} přímých vazeb`}{" "}
            — klikni a projdi scénu dál.
          </p>
        </div>
        <Link
          href="/sceny"
          className="whitespace-nowrap text-[11px] font-mono uppercase tracking-[0.15em] text-[#c8962e] transition-colors hover:text-white"
        >
          Celá síť →
        </Link>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full"
        role="group"
        aria-label={`Síť kolem ${centerTitle}`}
      >
        <defs>
          <radialGradient id="egoCenterGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#c8962e" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#c8962e" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx={CX} cy={CY} r={72} fill="url(#egoCenterGlow)" pointerEvents="none" />

        {points.map((p) => (
          <line
            key={`e-${p.id}`}
            x1={CX}
            y1={CY}
            x2={p.x}
            y2={p.y}
            stroke="rgba(255,255,255,0.10)"
            strokeWidth={1}
          />
        ))}

        <circle cx={CX} cy={CY} r={20} fill="#c8962e" />
        <circle cx={CX} cy={CY} r={26} fill="none" stroke="rgba(232,180,85,0.5)" strokeWidth={1} />
        <text
          x={CX}
          y={CY + 48}
          textAnchor="middle"
          fontSize={14}
          fontWeight={700}
          fill="#ffffff"
        >
          {truncate(centerTitle, 22)}
        </text>

        {points.map((p) => {
          const anchor: "start" | "end" | "middle" =
            p.x > CX + 20 ? "start" : p.x < CX - 20 ? "end" : "middle";
          const lx =
            anchor === "start" ? p.x + 15 : anchor === "end" ? p.x - 15 : p.x;
          const ly =
            anchor === "middle" ? (p.y > CY ? p.y + 24 : p.y - 15) : p.y + 4;
          return (
            <a
              key={p.id}
              href={p.route}
              className="ego-link"
              aria-label={`${p.title} (${p.type})`}
            >
              <circle cx={p.x} cy={p.y} r={18} fill="transparent" />
              <circle className="ego-node" cx={p.x} cy={p.y} r={8} fill={TYPE_FILL[p.type] ?? "#999999"} />
              <text x={lx} y={ly} textAnchor={anchor} fontSize={12} fill="rgba(255,255,255,0.72)">
                {truncate(p.title, 18)}
              </text>
            </a>
          );
        })}
      </svg>
    </section>
  );
}
