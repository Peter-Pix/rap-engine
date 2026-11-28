import { redirect } from "next/navigation";

/**
 * Nálady byly sloučeny do žánrů (taxonomická fúze 12. 10. 2026).
 * Typ `mood` už neexistuje (0 entit) — přesměruj na /zanry.
 */
export default function NaladyPage() {
  redirect("/zanry");
}
