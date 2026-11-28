import { redirect } from "next/navigation";

/**
 * Témata byla sloučena do žánrů (taxonomická fúze 12. 10. 2026).
 * Typ `theme` už neexistuje (0 entit) — přesměruj na /zanry.
 */
export default function TemataPage() {
  redirect("/zanry");
}
