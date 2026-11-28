import fs from "node:fs";
import path from "node:path";

/**
 * Lokální zdroj pravdy pro koncerty/akce CZ/SK rapu.
 *
 * Eventy žijí v trackovaném `content/events.json` (ne v `.data/` — to je
 * gitignorované). Čtou se při buildu (server komponenta), takže žádný runtime
 * vendor call, žádný API klíč, žádná mrtvá závislost (44rap byl vypnutý —
 * `account_api_key_blocked`).
 *
 * Obnovu zajišťuje `scripts/ingest-events.py` + GitHub Actions cron
 * (`.github/workflows/ingest-events.yml`), který po změně otevře PR.
 */

export type EventType =
  | "concert"
  | "festival"
  | "party"
  | "battle"
  | "meet_greet"
  | "other";

export interface RapEvent {
  id: string;
  title: string;
  venue: string;
  city: string;
  country: "CZ" | "SK" | "CZ/SK";
  /** ISO 8601 */
  event_date: string;
  event_type: EventType;
  lineup: string[];
  headliners: string[];
  ticket_url?: string;
  source: string; // "songkick" | "manual" | …
  source_url?: string;
}

interface EventsFile {
  generatedAt: string;
  events: RapEvent[];
}

const EVENTS_PATH = path.join(process.cwd(), "content", "events.json");

let _cache: RapEvent[] | null = null;

export function readEvents(): RapEvent[] {
  if (_cache !== null) return _cache;
  try {
    const raw = fs.readFileSync(EVENTS_PATH, "utf-8");
    const data = JSON.parse(raw) as EventsFile;
    _cache = Array.isArray(data.events) ? data.events : [];
  } catch {
    _cache = [];
  }
  return _cache;
}

function norm(s: string): string {
  return s.toLowerCase().trim();
}

export function readUpcomingEventsForArtist(
  artistName: string,
  limit = 5,
): RapEvent[] {
  const now = Date.now();
  const target = norm(artistName);
  return readEvents()
    .filter((e) => {
      if (Date.parse(e.event_date) < now) return false;
      const hl = (e.headliners || []).some((h) => norm(h) === target);
      const lu = (e.lineup || []).some((l) => norm(l) === target);
      return hl || lu;
    })
    .sort((a, b) => Date.parse(a.event_date) - Date.parse(b.event_date))
    .slice(0, limit);
}

export function readAllUpcomingEvents(): RapEvent[] {
  const now = Date.now();
  return readEvents()
    .filter((e) => Date.parse(e.event_date) >= now)
    .sort((a, b) => Date.parse(a.event_date) - Date.parse(b.event_date));
}
