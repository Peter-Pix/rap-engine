import type { ReactNode } from "react";

/**
 * CollapsibleSection — sbalitelná sekce profilu.
 *
 * Proč: bohatý profil má 7–9 tisíc slov a 400–500 odkazů v jednom sloupci.
 * Člověk, který přišel z Googlu, se v tom ztratí. Skrýváme ale **jen to
 * druhořadé** — jméno, věk, hák, label, spolupráce a diskografie zůstávají
 * vždy vidět.
 *
 * Postaveno na nativním `<details>`:
 *  - **Obsah je vždy v DOM** (jen složený), takže ho Google vidí a indexuje.
 *    Není to skrytý text ani lazy-load.
 *  - Funguje bez JS — klávesnice, čtečky i starý prohlížeč.
 *  - `data-jump-section` / `data-jump-label` zůstávají, takže sticky navigace
 *    sekci pořád najde a umí ji rozbalit.
 *
 * Pravidlo „kde není co skrývat, necháme otevřeno": `defaultOpen` se počítá
 * z bohatosti profilu (viz page-helpers). (23. 12. 2026)
 */

interface Props {
  label: string;
  /** Krátký náhled s čísly — důvod kliknout: „34 releasů · 16 alb". */
  preview?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}

export function CollapsibleSection({ label, preview, defaultOpen = false, children }: Props) {
  return (
    <details
      open={defaultOpen}
      data-jump-section
      data-jump-label={label}
      className="group/collapse scroll-mt-24"
    >
      <summary className="flex cursor-pointer list-none items-baseline gap-3 py-1 [&::-webkit-details-marker]:hidden">
        <h2 className="text-[11px] font-mono uppercase tracking-[0.25em] text-white/40 group-open/collapse:text-white/60 transition-colors">
          {label}
        </h2>
        {preview && (
          <span className="text-[11px] font-mono tracking-wide text-white/25 group-open/collapse:text-white/15 transition-colors">
            {preview}
          </span>
        )}
        <span
          aria-hidden="true"
          className="ml-auto text-white/25 text-sm leading-none select-none transition-transform duration-300 group-open/collapse:rotate-45"
        >
          +
        </span>
      </summary>
      <div className="pt-4">{children}</div>
    </details>
  );
}
