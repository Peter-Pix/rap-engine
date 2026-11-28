import { redirect } from "next/navigation";

/**
 * Event entity stránky neexistují (typ `event` má 0 entit) — akce se čtou
 * z `content/events.json` a linkují přímo na vstupenky. Stale odkazy na
 * `/akce/<slug>` přesměrujeme na přehled.
 */
export default function AkceSlugPage() {
  redirect("/akce");
}
