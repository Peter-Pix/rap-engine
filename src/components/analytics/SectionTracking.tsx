"use client";

import { useEffect } from "react";
import { trackEvent } from "@/lib/analytics";

/**
 * SectionTracking — měří, jestli lidé sbalitelné sekce otevírají.
 *
 * Proč: bez toho bychom po zavedení `<details>` věděli jen to, že CTR stoupl
 * nebo neklesl. Tohle řekne **kterou sekci** lidé otevírají a jak často —
 * tedy které informace je skutečně zajímají, a které tam můžeme nechat schované
 * (nebo naopak vrátit nahoru).
 *
 * Implementace: jeden listener na dokumentu (capture fáze), protože `toggle`
 * na `<details>` nebublá. Data posílá jako `section_toggle` s labelem sekce
 * z `data-jump-label`.
 */
export function SectionTracking() {
  useEffect(() => {
    const onToggle = (e: Event) => {
      const el = e.target;
      if (!(el instanceof HTMLDetailsElement)) return;
      const label = el.dataset.jumpLabel ?? el.closest("[data-jump-label]")?.getAttribute("data-jump-label");
      if (!label) return;
      trackEvent("section_toggle", {
        section: label,
        state: el.open ? "open" : "close",
        page: window.location.pathname,
      });
    };
    document.addEventListener("toggle", onToggle, true);
    return () => document.removeEventListener("toggle", onToggle, true);
  }, []);

  return null;
}
