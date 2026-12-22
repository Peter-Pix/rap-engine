#!/usr/bin/env python3
"""
Ingest nadcházejících CZ/SK rap koncertů ze Songkicku do content/events.json.

Zdroj pravdy je lokální `content/events.json` (trackovaný). Tenhle skript ho
obnovuje — pro každého interpreta s MBID v `content/entities/artist_*/meta.json`
zavolá Songkick calendar API a sloučí výsledky do jednotné struktury.

Spouští se z GitHub Actions cronu (`.github/workflows/ingest-events.yml`),
který po změně otevře PR. Lokálně:

    SONGKICK_API_KEY=... python3 scripts/ingest-events.py

Bez SONGKICK_API_KEY skript jen vyfiltruje prošlé akce a nic nového nepřidá.
"""

import json
import os
import re
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EVENTS_PATH = ROOT / "content" / "events.json"
ENTITIES_DIR = ROOT / "content" / "entities"

SONGKICK_API = "https://api.songkick.com/api/3.0"
API_KEY = os.environ.get("SONGKICK_API_KEY", "").strip()

MBID_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"
)


def load_events() -> list[dict]:
    if EVENTS_PATH.exists():
        try:
            return json.loads(EVENTS_PATH.read_text()).get("events", [])
        except (json.JSONDecodeError, OSError):
            return []
    return []


def collect_artist_mbids() -> dict[str, str]:
    """slug → mbid pro interprety s validní MBID."""
    out: dict[str, str] = {}
    if not ENTITIES_DIR.is_dir():
        return out
    for meta in ENTITIES_DIR.glob("artist_*/meta.json"):
        try:
            data = json.loads(meta.read_text())
        except (json.JSONDecodeError, OSError):
            continue
        mbid = data.get("mbid")
        title = data.get("title") or ""
        if isinstance(mbid, str) and MBID_RE.match(mbid) and title:
            out[meta.parent.name] = mbid
    return out


def map_country(name: str) -> str:
    n = (name or "").lower()
    if "czech" in n:
        return "CZ"
    if "slovak" in n:
        return "SK"
    return "CZ/SK"


def to_iso(raw) -> str:
    if not raw:
        return ""
    if isinstance(raw, str):
        return raw
    try:
        dt = raw.get("datetime") or raw.get("date")
        if dt:
            return dt
    except (AttributeError, TypeError):
        pass
    return ""


def songkick_calendar(mbid: str) -> list[dict]:
    """Vrátí nadcházející eventy pro MBID, prázdný list při chybě."""
    if not API_KEY:
        return []
    url = f"{SONGKICK_API}/artists/mbid:{mbid}/calendar.json?apikey={API_KEY}"
    req = urllib.request.Request(
        url, headers={"User-Agent": "rap-knowledge-graph/1.0"}
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = json.loads(resp.read())
    except Exception as exc:  # noqa: BLE001
        print(f"  ! {mbid}: {exc}", file=sys.stderr)
        return []

    events = []
    for entry in (
        data.get("resultsPage", {})
        .get("results", {})
        .get("event", [])
    ):
        venue = entry.get("venue") or {}
        metro = venue.get("metroArea") or {}
        lineup, headliners = [], []
        for perf in entry.get("performance", []):
            name = (perf.get("artist") or {}).get("displayName")
            if not name:
                continue
            lineup.append(name)
            if perf.get("billing") == "headline":
                headliners.append(name)

        uri = entry.get("uri")
        events.append({
            "id": f"songkick-{entry.get('id')}",
            "title": entry.get("displayName") or "Koncert",
            "venue": venue.get("displayName") or "",
            "city": metro.get("displayName") or "",
            "country": map_country((metro.get("country") or {}).get("displayName")),
            "event_date": to_iso(entry.get("start")),
            "event_type": (
                "festival"
                if "festival" in (entry.get("type") or "").lower()
                else "concert"
            ),
            "lineup": lineup,
            "headliners": headliners,
            "ticket_url": uri,
            "source": "songkick",
            "source_url": uri,
        })
    return events


def main() -> int:
    raise SystemExit("Catalog freeze: job paused")
    events = load_events()
    existing_ids = {e.get("id") for e in events}

    if API_KEY:
        mbids = collect_artist_mbids()
        print(f"Songkick ingest: {len(mbids)} interpretů s MBID")
        added = 0
        for slug, mbid in mbids.items():
            for ev in songkick_calendar(mbid):
                if ev["id"] in existing_ids:
                    continue
                events.append(ev)
                existing_ids.add(ev["id"])
                added += 1
        print(f"Přidáno {added} nových akcí")
    else:
        print("SONGKICK_API_KEY není nastaven — jen vyfiltruju prošlé akce.")

    # Vyfiltruj prošlé akce (dnešní necháme).
    now = datetime.now(timezone.utc)
    kept = []
    for ev in events:
        dt = None
        try:
            dt = datetime.fromisoformat(ev.get("event_date", ""))
        except (ValueError, TypeError):
            dt = None
        if dt is not None and dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        if dt is None or dt >= now:
            kept.append(ev)

    # Dedupe + seřaď podle data.
    seen, unique = set(), []
    for ev in sorted(kept, key=lambda e: e.get("event_date", "")):
        if ev.get("id") in seen:
            continue
        seen.add(ev.get("id"))
        unique.append(ev)

    out = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "events": unique,
    }
    EVENTS_PATH.parent.mkdir(parents=True, exist_ok=True)
    EVENTS_PATH.write_text(
        json.dumps(out, ensure_ascii=False, indent=2) + "\n"
    )
    print(f"Zapsáno {len(unique)} akcí do {EVENTS_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
